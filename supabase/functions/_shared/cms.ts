import { createClient, type SupabaseClient, type User } from "https://esm.sh/@supabase/supabase-js@2.118.0";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin",
};

export function jsonResponse(status: number, body: Record<string, unknown>, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, ...headers },
  });
}

export interface OwnerContext {
  user: User;
  requestClient: SupabaseClient;
  adminClient: SupabaseClient;
}

export async function requireOwner(request: Request): Promise<OwnerContext | Response> {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) {
    return jsonResponse(503, { error: "Server-side CMS configuration is incomplete." });
  }

  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return jsonResponse(401, { error: "Sign in to continue." });

  const requestClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: authData, error: authError } = await requestClient.auth.getUser(token);
  if (authError || !authData.user) return jsonResponse(401, { error: "Your session has expired. Sign in again." });

  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: owner, error: ownerError } = await adminClient
    .from("portfolio_owners")
    .select("user_id")
    .eq("user_id", authData.user.id)
    .eq("role", "owner")
    .maybeSingle();
  if (ownerError || !owner) return jsonResponse(403, { error: "Owner access is required." });

  return { user: authData.user, requestClient, adminClient };
}

export function isWebP(bytes: Uint8Array) {
  return bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
}

export function collectMediaIds(value: unknown, result = new Set<string>()): Set<string> {
  if (typeof value === "string") {
    const match = /^media:\/\/([0-9a-f-]{36})$/i.exec(value);
    if (match) result.add(match[1]);
  } else if (Array.isArray(value)) {
    for (const entry of value) collectMediaIds(entry, result);
  } else if (typeof value === "object" && value !== null) {
    for (const entry of Object.values(value)) collectMediaIds(entry, result);
  }
  return result;
}

export function containsMedia(value: unknown, id: string): boolean {
  if (typeof value === "string") return value === `media://${id}`;
  if (Array.isArray(value)) return value.some((entry) => containsMedia(entry, id));
  if (typeof value === "object" && value !== null) return Object.values(value).some((entry) => containsMedia(entry, id));
  return false;
}
