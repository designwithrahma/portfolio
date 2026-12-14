import { jsonResponse, requireOwner } from "../_shared/cms.ts";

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
  if (request.method !== "POST") return jsonResponse(405, { error: "Use POST to remove media." });

  try {
    const ownerResult = await requireOwner(request);
    if (ownerResult instanceof Response) return ownerResult;
    const { user, adminClient } = ownerResult;
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonResponse(400, { error: "Media ID is invalid." });

    const { data: asset, error: assetError } = await adminClient
      .from("media_assets")
      .select("id, storage_path, thumbnail_path, created_by")
      .eq("id", id)
      .maybeSingle();
    if (assetError || !asset) return jsonResponse(404, { error: "Media asset was not found." });
    if (asset.created_by !== user.id) return jsonResponse(403, { error: "You cannot remove this media asset." });

    const { data: references, error: referenceError } = await adminClient.rpc("is_portfolio_media_referenced", {
      p_media_id: id,
    });
    if (referenceError || !references) {
      return jsonResponse(503, { error: "Media usage could not be checked. The image was not deleted." });
    }
    const locations = [references.draft && "the current draft", references.published && "the live portfolio", references.history && "a saved revision"].filter(Boolean);
    if (locations.length) {
      const nextStep = references.published
        ? " Remove the reference from public content and publish that change."
        : references.draft
          ? " Remove the reference from the draft and save it."
          : "";
      const historyNote = references.history
        ? " Revision cleanup is not available in the control center, so media referenced by history cannot currently be deleted."
        : "";
      return jsonResponse(409, { error: `This image is still used by ${locations.join(", ")}.${nextStep}${historyNote}` });
    }

    const privateStorage = adminClient.storage.from("portfolio-media-drafts");
    const publicStorage = adminClient.storage.from("portfolio-media-public");
    const [privateRemoval, publicRemoval] = await Promise.all([
      privateStorage.remove([asset.storage_path, asset.thumbnail_path]),
      publicStorage.remove([`published/${id}.webp`, `published/${id}-thumb.webp`]),
    ]);
    if (privateRemoval.error || publicRemoval.error) {
      return jsonResponse(502, { error: "Storage did not confirm deletion. The media record was kept." });
    }
    const { error: removeError } = await adminClient.from("media_assets").delete().eq("id", id);
    if (removeError) return jsonResponse(500, { error: "The stored image was removed but its metadata needs cleanup by the owner." });
    try {
      const { error: auditError } = await adminClient.from("audit_events").insert({ actor_id: user.id, action: "delete_image", entity_id: id });
      if (auditError) console.error("delete-image audit event could not be saved", auditError.message);
    } catch (auditError) {
      console.error("delete-image audit event could not be saved", auditError instanceof Error ? auditError.message : "unknown error");
    }
    return jsonResponse(200, { removed: true });
  } catch (error) {
    console.error("delete-image failed", error instanceof Error ? error.message : "unknown error");
    return jsonResponse(500, { error: "The image could not be deleted. It has not been unlinked from portfolio content." });
  }
});
