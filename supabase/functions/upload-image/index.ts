import { corsHeaders, isWebP, jsonResponse, requireOwner } from "../_shared/cms.ts";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_THUMBNAIL_BYTES = 1024 * 1024;
const MAX_UPLOADS_PER_HOUR = 50;

function cleanText(value: FormDataEntryValue | null, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse(405, { error: "Use POST to upload an image." });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_FILE_BYTES + MAX_THUMBNAIL_BYTES + 128 * 1024) {
    return jsonResponse(413, { error: "The optimized image is too large. Choose a smaller image." });
  }

  try {
    const ownerResult = await requireOwner(request);
    if (ownerResult instanceof Response) return ownerResult;
    const { user, adminClient } = ownerResult;
    const form = await request.formData();
    const image = form.get("image");
    const thumbnail = form.get("thumbnail");
    if (!(image instanceof File) || !(thumbnail instanceof File)) {
      return jsonResponse(400, { error: "An optimized image and thumbnail are required." });
    }
    if (image.size <= 0 || image.size > MAX_FILE_BYTES || thumbnail.size <= 0 || thumbnail.size > MAX_THUMBNAIL_BYTES) {
      return jsonResponse(413, { error: "Images must be under 10 MB and thumbnails under 1 MB." });
    }
    if (image.type !== "image/webp" || thumbnail.type !== "image/webp") {
      return jsonResponse(415, { error: "Only optimized WebP images are accepted." });
    }
    const [imageBytes, thumbnailBytes] = await Promise.all([image.arrayBuffer(), thumbnail.arrayBuffer()]);
    if (!isWebP(new Uint8Array(imageBytes)) || !isWebP(new Uint8Array(thumbnailBytes))) {
      return jsonResponse(415, { error: "The uploaded file signature is not a valid WebP image." });
    }

    const { count, error: countError } = await adminClient
      .from("media_assets")
      .select("id", { count: "exact", head: true })
      .eq("created_by", user.id)
      .gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if (countError) return jsonResponse(503, { error: "Media storage is temporarily unavailable." });
    if ((count ?? 0) >= MAX_UPLOADS_PER_HOUR) {
      return jsonResponse(429, { error: "Upload limit reached. Try again in an hour." });
    }

    const id = crypto.randomUUID();
    const imagePath = `drafts/${user.id}/${id}.webp`;
    const thumbnailPath = `thumbnails/${user.id}/${id}.webp`;
    const storage = adminClient.storage.from("portfolio-media-drafts");
    const [imageUpload, thumbnailUpload] = await Promise.all([
      storage.upload(imagePath, new Blob([imageBytes], { type: "image/webp" }), {
        contentType: "image/webp", cacheControl: "3600", upsert: false,
      }),
      storage.upload(thumbnailPath, new Blob([thumbnailBytes], { type: "image/webp" }), {
        contentType: "image/webp", cacheControl: "3600", upsert: false,
      }),
    ]);
    if (imageUpload.error || thumbnailUpload.error) {
      await storage.remove([imagePath, thumbnailPath]);
      return jsonResponse(502, { error: "The image could not be stored. Please retry." });
    }

    const width = Number(form.get("width"));
    const height = Number(form.get("height"));
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 8192 || height > 8192) {
      await storage.remove([imagePath, thumbnailPath]);
      return jsonResponse(400, { error: "Image dimensions are invalid." });
    }

    const { data: asset, error: insertError } = await adminClient
      .from("media_assets")
      .insert({
        id,
        storage_path: imagePath,
        thumbnail_path: thumbnailPath,
        mime_type: "image/webp",
        byte_size: image.size,
        thumbnail_size: thumbnail.size,
        width,
        height,
        title: cleanText(form.get("title"), 140),
        alt_text: cleanText(form.get("altText"), 300),
        description: cleanText(form.get("description"), 1000),
        created_by: user.id,
      })
      .select("id, storage_path, thumbnail_path, mime_type, byte_size, thumbnail_size, width, height, title, alt_text, description, focal_x, focal_y, created_by, created_at, updated_at")
      .single();
    if (insertError || !asset) {
      await storage.remove([imagePath, thumbnailPath]);
      return jsonResponse(500, { error: "Image metadata could not be saved. The upload was rolled back." });
    }

    try {
      const { error: auditError } = await adminClient.from("audit_events").insert({
        actor_id: user.id,
        action: "upload_image",
        entity_id: id,
        metadata: { byteSize: image.size, width, height, mimeType: "image/webp" },
      });
      if (auditError) console.error("upload-image audit event could not be saved", auditError.message);
    } catch (auditError) {
      console.error("upload-image audit event could not be saved", auditError instanceof Error ? auditError.message : "unknown error");
    }
    return jsonResponse(201, { asset });
  } catch (error) {
    console.error("upload-image failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(500, { error: "The upload failed. No image was published; try again." });
  }
});
