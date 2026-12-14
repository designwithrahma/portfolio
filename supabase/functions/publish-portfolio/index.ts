import { collectMediaIds, jsonResponse, requireOwner } from "../_shared/cms.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST") return jsonResponse(405, { error: "Use POST to publish." });

  try {
    const ownerResult = await requireOwner(request);
    if (ownerResult instanceof Response) return ownerResult;
    const { user, requestClient, adminClient } = ownerResult;
    const body = await request.json().catch(() => null);
    const expectedVersion = Number(body?.expectedVersion);
    const expectedPublishedVersion = Number(body?.expectedPublishedVersion);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      return jsonResponse(400, { error: "Save the draft before publishing." });
    }
    if (!Number.isSafeInteger(expectedPublishedVersion) || expectedPublishedVersion < 0) {
      return jsonResponse(400, { error: "Reload the published version before publishing." });
    }

    const { data: draft, error: draftError } = await adminClient
      .from("portfolio_drafts")
      .select("document, version")
      .eq("id", "default")
      .maybeSingle();
    if (draftError || !draft) return jsonResponse(404, { error: "Draft not found. Save it before publishing." });
    if (Number(draft.version) !== expectedVersion) {
      return jsonResponse(409, { error: "This draft changed in another session. Reload it before publishing." });
    }
    const { data: published, error: publishedError } = await adminClient
      .from("published_portfolio")
      .select("version")
      .eq("id", "default")
      .maybeSingle();
    if (publishedError) return jsonResponse(503, { error: "The published version could not be checked. Reload and try again." });
    if (Number(published?.version ?? 0) !== expectedPublishedVersion) {
      return jsonResponse(409, { error: "Published content changed in another session. Reload before publishing." });
    }

    // Validate before any private image is copied into public storage. The
    // transactional publish RPC validates again after checking the version.
    const { error: validationError } = await adminClient.rpc("validate_portfolio_document", {
      p_document: draft.document,
    });
    if (validationError) {
      return jsonResponse(422, { error: "The draft is invalid and cannot be published. Fix the content and try again." });
    }

    const { data: publicDocument, error: projectionError } = await adminClient
      .rpc("portfolio_public_projection", { p_document: draft.document });
    if (projectionError || !publicDocument) {
      return jsonResponse(422, { error: "The draft could not be prepared for publication." });
    }

    // Only media referenced by the public projection is promoted. Draft-only
    // uploads remain in the private bucket and are not made publicly readable.
    const ids = [...collectMediaIds(publicDocument)];
    if (ids.length) {
      const { data: assets, error: assetsError } = await adminClient
        .from("media_assets")
        .select("id, storage_path, thumbnail_path, created_by")
        .in("id", ids);
      if (assetsError || !assets || assets.length !== ids.length) {
        return jsonResponse(422, { error: "A project references media that no longer exists. Fix the reference before publishing." });
      }
      for (const asset of assets) {
        if (asset.created_by !== user.id) return jsonResponse(403, { error: "A referenced media asset is not owned by this account." });
        const [image, thumbnail] = await Promise.all([
          adminClient.storage.from("portfolio-media-drafts").download(asset.storage_path),
          adminClient.storage.from("portfolio-media-drafts").download(asset.thumbnail_path),
        ]);
        if (image.error || thumbnail.error || !image.data || !thumbnail.data) {
          return jsonResponse(422, { error: "A referenced image is missing from private storage." });
        }
        const publicStorage = adminClient.storage.from("portfolio-media-public");
        const [publishedImage, publishedThumbnail] = await Promise.all([
          publicStorage.upload(`published/${asset.id}.webp`, image.data, {
            contentType: "image/webp", cacheControl: "31536000", upsert: true,
          }),
          publicStorage.upload(`published/${asset.id}-thumb.webp`, thumbnail.data, {
            contentType: "image/webp", cacheControl: "31536000", upsert: true,
          }),
        ]);
        if (publishedImage.error || publishedThumbnail.error) {
          return jsonResponse(502, { error: "Published image storage could not be prepared. The prior published site remains unchanged." });
        }
      }
    }

    // The owner-scoped RPC rechecks both draft and published versions before it
    // atomically swaps the snapshot. A concurrent edit/rollback wins cleanly;
    // copied but unreferenced objects are not included in the live document.
    const { data: result, error: publishError } = await requestClient.rpc("publish_portfolio_draft", {
      p_expected_version: expectedVersion,
      p_expected_published_version: expectedPublishedVersion,
    });
    if (publishError) {
      const conflict = publishError.code === "40001";
      return jsonResponse(conflict ? 409 : 422, {
        error: conflict ? "This draft changed before publication. Reload and try again." : "Publishing failed. The previous published version is still active.",
      });
    }

    const row = Array.isArray(result) ? result[0] : result;
    const resultVersion = Number(row?.version);
    const publishedVersion = Number.isSafeInteger(resultVersion) && resultVersion > 0
      ? resultVersion
      : expectedVersion;
    return jsonResponse(200, { version: publishedVersion, publishedAt: row?.published_at ?? new Date().toISOString() });
  } catch (error) {
    console.error("publish-portfolio failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(500, { error: "Publishing failed. The previous published version remains available." });
  }
});
