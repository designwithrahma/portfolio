import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";

export const SUPABASE_URL = url.replace(/\/$/, "");
export const SUPABASE_ANON_KEY = anonKey;
export const isCmsConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

/** The browser receives only the public anon key. Database RLS is the authority. */
export const supabase: SupabaseClient | null = isCmsConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
      global: {
        headers: { "X-Client-Info": "designwithrahma-portfolio" },
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error("The owner control center is not configured yet.");
  return supabase;
}

export function publicMediaUrl(mediaId: string): string {
  if (!SUPABASE_URL) return "";
  const path = `published/${encodeURIComponent(mediaId)}.webp`;
  return `${SUPABASE_URL}/storage/v1/object/public/portfolio-media-public/${path}`;
}

export function resolveMediaReference(value: string, previewUrls?: Record<string, string>): string {
  const match = /^media:\/\/([0-9a-f-]{36})$/i.exec(value);
  if (!match) return value;
  const id = match[1];
  return previewUrls?.[id] ?? publicMediaUrl(id);
}
