import type { SupabaseClient } from "@supabase/supabase-js";
import type { PortfolioDocument } from "@/cms/schema";
import { isRecord } from "@/cms/schema";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/cms/supabase";

export interface MediaAsset {
  id: string;
  storage_path: string;
  thumbnail_path: string;
  mime_type: string;
  byte_size: number;
  thumbnail_size: number;
  width: number;
  height: number;
  title: string;
  alt_text: string;
  description: string;
  focal_x: number;
  focal_y: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  previewUrl: string;
  thumbnailUrl: string;
}

export async function loadMediaAssets(client: SupabaseClient): Promise<MediaAsset[]> {
  const { data, error } = await client
    .from("media_assets")
    .select("id, storage_path, thumbnail_path, mime_type, byte_size, thumbnail_size, width, height, title, alt_text, description, focal_x, focal_y, created_by, created_at, updated_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!data?.length) return [];
  const paths = data.flatMap((asset) => [asset.storage_path, asset.thumbnail_path]);
  const { data: signed, error: signedError } = await client
    .storage.from("portfolio-media-drafts")
    .createSignedUrls(paths, 60 * 60);
  if (signedError) throw signedError;
  const urlByPath = new Map((signed ?? []).map((entry) => [entry.path, entry.signedUrl]));
  return data.map((asset) => ({
    ...asset,
    focal_x: Number(asset.focal_x),
    focal_y: Number(asset.focal_y),
    previewUrl: urlByPath.get(asset.storage_path) ?? "",
    thumbnailUrl: urlByPath.get(asset.thumbnail_path) ?? "",
  }));
}

export function findMediaReferences(document: PortfolioDocument, mediaId: string) {
  const path = `media://${mediaId}`;
  const uses: string[] = [];
  const scan = (value: unknown, label: string) => {
    if (typeof value === "string" && value === path) uses.push(label);
    else if (Array.isArray(value)) value.forEach((entry, index) => scan(entry, `${label} item ${index + 1}`));
    else if (isRecord(value)) {
      for (const [key, entry] of Object.entries(value)) scan(entry, `${label} / ${key}`);
    }
  };
  document.projects.forEach((project) => {
    if (project.cover === path) uses.push(`${project.title} cover`);
    if (project.icon === path) uses.push(`${project.title} icon`);
    project.gallery.forEach((image, index) => { if (image.src === path) uses.push(`${project.title} gallery ${index + 1}`); });
    project.mobileScreens.forEach((image, index) => { if (image.src === path) uses.push(`${project.title} mobile screen ${index + 1}`); });
    scan(project.links.custom, `${project.title} custom links`);
  });
  if (document.about.profilePhoto === path) uses.push("About profile image");
  scan(document.site, "Site metadata");
  scan(document.about.achievements, "About achievements");
  scan(document.about.supportingBlocks, "About section");
  scan(document.contact.socials, "Contact social links");
  scan(document.desktop.shortcuts, "Desktop shortcuts");
  document.pages.forEach((page) => scan(page.blocks, `Page ${page.title}`));
  document.services.forEach((category) => {
    if (category.icon === path) uses.push(`${category.title} category icon`);
    category.services.forEach((service) => { if (service.icon === path) uses.push(`${service.title} icon`); });
  });
  return [...new Set(uses)];
}

export async function uploadOptimizedImage(
  client: SupabaseClient,
  form: FormData,
  onProgress: (percent: number) => void,
): Promise<unknown> {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError || !sessionData.session) throw new Error("Your owner session expired. Sign in again.");
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Media storage is not configured.");

  return await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${SUPABASE_URL}/functions/v1/upload-image`);
    request.setRequestHeader("Authorization", `Bearer ${sessionData.session.access_token}`);
    request.setRequestHeader("apikey", SUPABASE_ANON_KEY);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Upload connection failed. Check your connection and try again."));
    request.onabort = () => reject(new Error("Upload was cancelled."));
    request.onload = () => {
      let result: Record<string, unknown> = {};
      try { result = JSON.parse(request.responseText); } catch { /* error below is intentionally generic */ }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(typeof result.error === "string" ? result.error : "The image upload failed."));
        return;
      }
      resolve(result.asset);
    };
    request.send(form);
  });
}

export function asMediaAsset(value: unknown): MediaAsset | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.storage_path !== "string") return null;
  return {
    id: value.id,
    storage_path: value.storage_path,
    thumbnail_path: typeof value.thumbnail_path === "string" ? value.thumbnail_path : "",
    mime_type: typeof value.mime_type === "string" ? value.mime_type : "image/webp",
    byte_size: Number(value.byte_size) || 0,
    thumbnail_size: Number(value.thumbnail_size) || 0,
    width: Number(value.width) || 0,
    height: Number(value.height) || 0,
    title: typeof value.title === "string" ? value.title : "",
    alt_text: typeof value.alt_text === "string" ? value.alt_text : "",
    description: typeof value.description === "string" ? value.description : "",
    focal_x: Number(value.focal_x ?? 0.5),
    focal_y: Number(value.focal_y ?? 0.5),
    created_by: typeof value.created_by === "string" ? value.created_by : "",
    created_at: typeof value.created_at === "string" ? value.created_at : new Date().toISOString(),
    updated_at: typeof value.updated_at === "string" ? value.updated_at : new Date().toISOString(),
    previewUrl: "",
    thumbnailUrl: "",
  };
}
