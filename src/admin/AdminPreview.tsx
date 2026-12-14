import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Eye, LoaderCircle } from "lucide-react";
import type { PortfolioDocument } from "@/cms/schema";
import { isRecord, validateDocument } from "@/cms/schema";
import { PortfolioProvider } from "@/cms/PortfolioProvider";
import { supabase } from "@/cms/supabase";
import { DesktopShell } from "@/components/portfolio/DesktopShell";

function collectMediaIds(value: unknown, ids = new Set<string>()) {
  if (typeof value === "string") {
    const match = /^media:\/\/([0-9a-f-]{36})$/i.exec(value);
    if (match) ids.add(match[1]);
  } else if (Array.isArray(value)) {
    value.forEach((entry) => collectMediaIds(entry, ids));
  } else if (isRecord(value)) {
    Object.values(value).forEach((entry) => collectMediaIds(entry, ids));
  }
  return ids;
}

function PreviewMessage({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-full place-items-center bg-[#e9e8e3] p-6 text-[#202023]">
      <section className="max-w-lg rounded-2xl border border-black/10 bg-[#f7f6f2] p-7 shadow-xl">
        <h1 className="text-xl font-semibold">Draft preview</h1>
        <p role="status" className="mt-2 text-sm leading-6 text-black/65">{children}</p>
        <a href="/admin" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white">
          <ArrowLeft size={15} /> Return to editor
        </a>
      </section>
    </main>
  );
}

export function AdminPreview() {
  const [document, setDocument] = useState<PortfolioDocument | null>(null);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setError("The secure content service is not configured. Draft preview is unavailable.");
      setLoading(false);
      return;
    }
    let active = true;
    let signedOut = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (!active || event !== "SIGNED_OUT") return;
      signedOut = true;
      setDocument(null);
      setPreviewUrls({});
      setError("Your owner session ended. Sign in again to preview unpublished content.");
      setLoading(false);
    });
    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        if (active && !signedOut) { setError("Sign in as the owner to preview unpublished content."); setLoading(false); }
        return;
      }
      const { data: permission, error: permissionError } = await supabase.rpc("is_portfolio_owner");
      if (permissionError || permission !== true) {
        if (active && !signedOut) { setError("Owner access is required to preview this draft."); setLoading(false); }
        return;
      }
      const { data, error: draftError } = await supabase
        .from("portfolio_drafts")
        .select("document")
        .eq("id", "default")
        .maybeSingle();
      if (draftError || !data?.document) {
        if (active && !signedOut) { setError("No saved draft exists yet. Save changes in the control center before previewing."); setLoading(false); }
        return;
      }
      const parsed = validateDocument(data.document);
      if (!parsed.ok) {
        if (active && !signedOut) { setError(`This draft could not be previewed: ${parsed.errors[0]}`); setLoading(false); }
        return;
      }

      const ids = [...collectMediaIds(parsed.document)];
      let urls: Record<string, string> = {};
      if (ids.length) {
        const { data: assets, error: mediaError } = await supabase
          .from("media_assets")
          .select("id, storage_path")
          .in("id", ids);
        if (mediaError) {
          if (active && !signedOut) { setError("Draft images could not be loaded. Check private media storage and try again."); setLoading(false); }
          return;
        }
        if (assets?.length) {
          const { data: signed, error: signedError } = await supabase
            .storage.from("portfolio-media-drafts")
            .createSignedUrls(assets.map((asset) => asset.storage_path), 60 * 60);
          if (signedError) {
            if (active && !signedOut) { setError("Private draft image previews could not be signed."); setLoading(false); }
            return;
          }
          const byPath = new Map((signed ?? []).map((entry) => [entry.path, entry.signedUrl]));
          urls = Object.fromEntries(assets.map((asset) => [asset.id, byPath.get(asset.storage_path) ?? ""]));
        }
      }
      if (active && !signedOut) {
        setDocument(parsed.document);
        setPreviewUrls(urls);
        setLoading(false);
      }
    })().catch((cause: unknown) => {
      if (active && !signedOut) {
        setError(cause instanceof Error ? cause.message : "The draft preview could not be loaded.");
        setLoading(false);
      }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  if (loading) return <PreviewMessage><span className="inline-flex items-center gap-2"><LoaderCircle className="animate-spin" size={16} /> Loading the saved owner draft…</span></PreviewMessage>;
  if (error || !document) return <PreviewMessage>{error || "No draft is available."}</PreviewMessage>;

  return (
    <PortfolioProvider initialDocument={document} previewUrls={previewUrls} loadPublished={false} includeUnpublished>
      <DesktopShell />
      <div className="fixed left-1/2 top-[max(8px,env(safe-area-inset-top))] z-[200] flex -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-[#111114]/90 px-3 py-2 text-white shadow-xl backdrop-blur-xl">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.12em] text-white/70"><Eye size={13} /> Owner draft preview</span>
        <a href="/admin" className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-black hover:bg-white/90">
          <ArrowLeft size={13} /> Return to editor
        </a>
      </div>
    </PortfolioProvider>
  );
}
