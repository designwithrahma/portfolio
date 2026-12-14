import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, CircleHelp, Clock3, Compass, FileImage, FileText, LayoutDashboard, LogOut, PackageOpen, Settings2, Shield, UserRound, Wrench } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import type { PortfolioDocument } from "@/cms/schema";
import { createInitialDraft, isRecord, validateDocument } from "@/cms/schema";
import { isCmsConfigured, supabase } from "@/cms/supabase";
import { AboutPanel, AppearancePanel, ContactSeoPanel, MfaPanel, OverviewPanel, PagesPanel, ProjectsPanel, ServicesPanel } from "./AdminEditors";
import { MediaLibrary } from "./MediaLibrary";
import { loadMediaAssets, type MediaAsset } from "./media";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "projects", label: "Projects", icon: PackageOpen },
  { id: "media", label: "Media Library", icon: FileImage },
  { id: "about", label: "About", icon: UserRound },
  { id: "services", label: "Services", icon: Wrench },
  { id: "pages", label: "Pages & Sections", icon: FileText },
  { id: "contact", label: "Contact & SEO", icon: Compass },
  { id: "appearance", label: "Appearance", icon: Settings2 },
  { id: "history", label: "Publishing History", icon: Clock3 },
] as const;

type PanelId = typeof NAV_ITEMS[number]["id"];
interface Revision { id: string; channel: "draft" | "published"; version: number; document: PortfolioDocument; note: string; created_at: string; }
interface AuditEvent { id: string; action: string; entity_id: string; metadata: Record<string, unknown>; created_at: string; }

const adminSurface = "min-h-0 flex-1 overflow-y-auto bg-[#eeede9] px-4 py-5 text-[#222225] sm:px-6 sm:py-7 xl:px-9";

function ErrorBanner({ children }: { children: string }) {
  return <p role="alert" className="mt-3 rounded-lg border border-red-900/10 bg-red-50 px-3 py-2 text-sm text-red-900">{children}</p>;
}

async function readFunctionError(error: unknown) {
  const fallback = error instanceof Error ? error.message : "Publishing failed. The previous public version remains active.";
  if (!isRecord(error) || !(error.context instanceof Response)) return fallback;
  const body: unknown = await error.context.clone().json().catch(() => null);
  return isRecord(body) && typeof body.error === "string" ? body.error : fallback;
}

function HistoryPanel({ revisions, auditEvents, onRestore, busy }: {
  revisions: Revision[]; auditEvents: AuditEvent[]; onRestore: (revision: Revision, target: "draft" | "published") => void; busy: boolean;
}) {
  return <section className="space-y-4" aria-labelledby="history-heading">
    <header><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Versioned content</p><h1 id="history-heading" className="mt-1 text-2xl font-semibold tracking-tight">Publishing History</h1><p className="mt-1 text-sm text-black/60">Saved snapshots are created on each draft save and publish. Restoring a published snapshot immediately changes public content.</p></header>
    <section className="rounded-xl border border-black/10 bg-white p-4 sm:p-5"><h2 className="text-sm font-semibold">Content revisions</h2><div className="mt-3 space-y-2">{revisions.map((revision) => <article key={revision.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-black/[.08] p-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wide ${revision.channel === "published" ? "bg-emerald-50 text-emerald-900" : "bg-black/[.05] text-black/65"}`}>{revision.channel}</span><span className="text-xs font-semibold">Version {revision.version}</span></div><p className="mt-1 truncate text-xs text-black/55">{revision.note || "Saved revision"}</p><time className="mt-1 block text-[10px] text-black/45" dateTime={revision.created_at}>{new Date(revision.created_at).toLocaleString()}</time></div><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => onRestore(revision, "draft")} className="min-h-10 rounded-lg border border-black/15 px-3 text-xs font-semibold disabled:opacity-50">Restore to draft</button>{revision.channel === "published" && <button disabled={busy} onClick={() => onRestore(revision, "published")} className="min-h-10 rounded-lg bg-[#202023] px-3 text-xs font-semibold text-white disabled:opacity-50">Restore live</button>}</div></article>)}{!revisions.length && <p className="rounded-lg bg-black/[.03] p-3 text-sm text-black/55">No revisions yet. Save a draft to create the first snapshot.</p>}</div></section>
    <section className="rounded-xl border border-black/10 bg-white p-4 sm:p-5"><h2 className="text-sm font-semibold">Recent owner actions</h2><div className="mt-3 space-y-2">{auditEvents.map((event) => <div key={event.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-black/[.06] pb-2"><div><p className="text-xs font-medium">{event.action.replace(/_/g, " ")}</p><p className="mt-0.5 text-[10px] text-black/50">{event.entity_id}{Object.keys(event.metadata ?? {}).length ? ` · ${JSON.stringify(event.metadata)}` : ""}</p></div><time className="text-[10px] text-black/45" dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time></div>)}{!auditEvents.length && <p className="text-xs text-black/50">No audit events have been recorded.</p>}</div></section>
  </section>;
}

export function AdminWorkspace({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const [panel, setPanel] = useState<PanelId>("overview");
  const [draft, setDraft] = useState<PortfolioDocument>(() => createInitialDraft());
  const [published, setPublished] = useState<PortfolioDocument | null>(null);
  const [version, setVersion] = useState(0);
  const [publishedVersion, setPublishedVersion] = useState(0);
  const [draftUpdatedAt, setDraftUpdatedAt] = useState("");
  const [publishedAt, setPublishedAt] = useState("");
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(createInitialDraft()));
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isDirty = useMemo(() => JSON.stringify(draft) !== savedJson, [draft, savedJson]);
  const activeLabel = NAV_ITEMS.find((item) => item.id === panel)?.label ?? "Owner Control Center";

  const loadWorkspace = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    const [draftResult, publishedResult, revisionResult, auditResult, mediaResult] = await Promise.all([
      client.from("portfolio_drafts").select("document, version, updated_at").eq("id", "default").maybeSingle(),
      client.from("published_portfolio").select("document, version, published_at").eq("id", "default").maybeSingle(),
      client.from("content_revisions").select("id, channel, version, document, note, created_at").order("created_at", { ascending: false }).limit(60),
      client.from("audit_events").select("id, action, entity_id, metadata, created_at").order("created_at", { ascending: false }).limit(30),
      loadMediaAssets(client),
    ]);
    if (draftResult.error) throw draftResult.error;
    if (publishedResult.error) throw publishedResult.error;
    if (revisionResult.error) throw revisionResult.error;
    if (auditResult.error) throw auditResult.error;

    if (draftResult.data?.document) {
      const result = validateDocument(draftResult.data.document);
      if (!result.ok) throw new Error(`Saved draft schema is invalid: ${result.errors[0]}`);
      setDraft(result.document);
      setVersion(Number(draftResult.data.version) || 0);
      setDraftUpdatedAt(draftResult.data.updated_at);
      setSavedJson(JSON.stringify(result.document));
    } else {
      const initial = createInitialDraft();
      setDraft(initial);
      setVersion(0);
      setDraftUpdatedAt("");
      setSavedJson(JSON.stringify(initial));
    }

    if (publishedResult.data?.document) {
      const result = validateDocument(publishedResult.data.document);
      if (!result.ok) throw new Error(`Published content schema is invalid: ${result.errors[0]}`);
      setPublished(result.document);
      setPublishedVersion(Number(publishedResult.data.version) || 0);
      setPublishedAt(publishedResult.data.published_at);
    } else {
      setPublished(null);
      setPublishedVersion(0);
      setPublishedAt("");
    }
    setRevisions((revisionResult.data ?? []) as Revision[]);
    setAuditEvents((auditResult.data ?? []) as AuditEvent[]);
    setAssets(mediaResult);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadWorkspace().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Owner content could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadWorkspace]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    return () => window.removeEventListener("beforeunload", warnBeforeLeave);
  }, [isDirty]);

  const reload = async () => {
    setError("");
    try { await loadWorkspace(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The latest content could not be loaded."); }
  };

  const reloadMedia = async () => {
    if (!supabase) return;
    try { setAssets(await loadMediaAssets(supabase)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The media library could not be refreshed."); }
  };

  const saveDraft = async () => {
    const client = supabase;
    if (!client || busy) return null;
    setBusy(true); setError(""); setNotice("");
    const checked = validateDocument(draft);
    if (!checked.ok) {
      setError(checked.errors.slice(0, 4).join(" "));
      setBusy(false);
      return null;
    }
    const { data, error: saveError } = await client.rpc("save_portfolio_draft", {
      p_document: checked.document,
      p_expected_version: version,
    });
    if (saveError) {
      setError(saveError.code === "40001" ? "This draft changed in another session. Reload before saving to avoid overwriting those edits." : saveError.message || "Draft could not be saved. Your previous saved version is unchanged.");
      setBusy(false);
      return null;
    }
    const savedVersion = Number(data) || version + 1;
    setVersion(savedVersion);
    setDraftUpdatedAt(new Date().toISOString());
    setSavedJson(JSON.stringify(checked.document));
    setNotice("Draft saved securely. It is not visible to public visitors until you publish.");
    await loadWorkspace().catch(() => undefined);
    setBusy(false);
    return savedVersion;
  };

  const preview = async () => {
    if (isDirty || version === 0) {
      const saved = await saveDraft();
      if (!saved) return;
    }
    window.location.assign("/admin/preview");
  };

  const publish = async () => {
    if (!supabase || busy) return;
    if (!window.confirm("Publish the validated draft to the public portfolio? Draft-only and review-only fields will remain private.")) return;
    const savedVersion = isDirty || version === 0 ? await saveDraft() : version;
    if (!savedVersion) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: publishError } = await supabase.functions.invoke("publish-portfolio", {
      body: { expectedVersion: savedVersion, expectedPublishedVersion: publishedVersion },
    });
    if (publishError) {
      const message = await readFunctionError(publishError);
      await loadWorkspace().catch(() => undefined);
      setError(message);
      setBusy(false);
      return;
    }
    if (data?.error) {
      await loadWorkspace().catch(() => undefined);
      setError(data.error);
      setBusy(false);
      return;
    }
    setNotice(`Published version ${data?.version ?? savedVersion}. The public snapshot has been updated.`);
    await reload();
    setBusy(false);
  };

  const restoreRevision = async (revision: Revision, target: "draft" | "published") => {
    if (!supabase || busy) return;
    const unsavedWarning = isDirty ? " You also have unsaved edits; continuing will replace the current editor copy." : "";
    const message = target === "published"
      ? `Restore published version ${revision.version} now? This will immediately replace the live portfolio.${unsavedWarning}`
      : `Restore version ${revision.version} into the draft? The current public version will not change.${unsavedWarning}`;
    if (!window.confirm(message)) return;
    setBusy(true); setError(""); setNotice("");
    const expectedVersion = target === "published" ? publishedVersion : version;
    const { error: restoreError } = await supabase.rpc("restore_portfolio_revision", {
      p_revision_id: revision.id,
      p_channel: target,
      p_expected_version: expectedVersion,
    });
    if (restoreError) {
      setError(restoreError.code === "40001"
        ? "The draft or published version changed in another session. Reload before restoring."
        : restoreError.message || "Revision restore failed.");
    } else setNotice(target === "published" ? "Published content restored from history." : "Revision copied to the draft. Review and publish when ready.");
    await loadWorkspace().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Restored content could not be refreshed."));
    setBusy(false);
  };

  const handleSignOut = () => {
    if (busy) return;
    if (isDirty && !window.confirm("You have unsaved draft edits. Sign out without saving them?")) return;
    onSignOut();
  };

  const renderPanel = () => {
    switch (panel) {
      case "overview": return <OverviewPanel document={draft} published={published} mediaCount={assets.length} lastUpdated={publishedAt || draftUpdatedAt || new Date().toISOString()} publishedVersion={publishedVersion} onNavigate={(next) => setPanel(next as PanelId)} />;
      case "projects": return <ProjectsPanel document={draft} setDocument={setDraft} assets={assets} />;
      case "media": return <MediaLibrary client={supabase!} assets={assets} draft={draft} published={published} onReload={reloadMedia} />;
      case "about": return <AboutPanel document={draft} setDocument={setDraft} assets={assets} />;
      case "services": return <ServicesPanel document={draft} setDocument={setDraft} />;
      case "pages": return <PagesPanel document={draft} setDocument={setDraft} assets={assets} />;
      case "contact": return <ContactSeoPanel document={draft} setDocument={setDraft} />;
      case "appearance": return <div className="space-y-4"><AppearancePanel document={draft} setDocument={setDraft} /><MfaPanel /></div>;
      case "history": return <HistoryPanel revisions={revisions} auditEvents={auditEvents} onRestore={(revision, target) => void restoreRevision(revision, target)} busy={busy} />;
    }
  };

  if (!isCmsConfigured || !supabase) return <main className={adminSurface}>CMS is not configured.</main>;
  return (
    <div className="flex h-full min-h-0 flex-col bg-[#eeede9] text-[#222225]">
      <header className="z-20 shrink-0 border-b border-black/10 bg-[#f7f6f2]">
        <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-6 xl:px-8">
          <a href="/" target="_blank" rel="noreferrer" className="min-w-0"><span className="block truncate font-mono text-[10px] uppercase tracking-[.14em] text-black/45">{draft.site.brandName || "Designwithrahma"}</span><span className="block truncate text-sm font-semibold">Owner Control Center</span></a>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 text-right sm:block"><p className="max-w-44 truncate text-xs font-medium">{session.user.email}</p><p className="text-[10px] text-black/45">Owner session</p></div>
            <a href="/" target="_blank" rel="noreferrer" className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-black/10 bg-white" aria-label="Open public portfolio"><ArrowUpRight size={16} /></a>
            <button type="button" aria-label="Sign out" disabled={busy} onClick={handleSignOut} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 text-xs font-semibold disabled:opacity-45"><LogOut size={14} /><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </div>
        <div className="flex items-center gap-3 overflow-x-auto border-t border-black/[.06] px-4 py-2 sm:px-6 xl:px-8">
          <span className="shrink-0 text-[11px] text-black/55">{isDirty ? "Unsaved changes" : `Saved${draftUpdatedAt ? ` · ${new Date(draftUpdatedAt).toLocaleTimeString()}` : " · not yet initialized"}`}</span>
          {notice && <span role="status" className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] text-emerald-900"><Check size={13} />{notice}</span>}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button type="button" disabled={busy || (!isDirty && version > 0)} onClick={() => void saveDraft()} className="min-h-10 rounded-lg border border-black/15 bg-white px-3 text-xs font-semibold disabled:opacity-45">{busy ? "Working…" : "Save draft"}</button>
            <button type="button" disabled={busy} onClick={() => void preview()} className="min-h-10 rounded-lg border border-black/15 bg-white px-3 text-xs font-semibold disabled:opacity-45">Preview</button>
            <button type="button" disabled={busy} onClick={() => void publish()} className="min-h-10 rounded-lg bg-[#202023] px-3 text-xs font-semibold text-white disabled:opacity-45">Publish</button>
          </div>
        </div>
        {error && <div className="px-4 pb-3 sm:px-6 xl:px-8"><ErrorBanner>{error}</ErrorBanner></div>}
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[224px] shrink-0 border-r border-black/10 bg-[#f7f6f2] p-3 lg:block" aria-label="Admin navigation">
          <nav className="space-y-1">{NAV_ITEMS.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => { setPanel(item.id); setNotice(""); }} aria-current={panel === item.id ? "page" : undefined} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm ${panel === item.id ? "bg-black/[.07] font-semibold text-black" : "text-black/65 hover:bg-black/[.035] hover:text-black"}`}><Icon size={16} strokeWidth={1.7} /><span>{item.label}</span></button>; })}</nav>
          <div className="mt-5 rounded-lg bg-black/[.035] p-3"><p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-black/55"><Shield size={12} /> Private workspace</p><p className="mt-2 text-[10px] leading-4 text-black/50">Owner-only data is protected by Supabase Auth and Postgres RLS.</p></div>
        </aside>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-black/[.08] bg-[#f7f6f2] px-4 py-2 lg:hidden"><label className="sr-only" htmlFor="admin-mobile-nav">Admin section</label><select id="admin-mobile-nav" value={panel} onChange={(event) => setPanel(event.target.value as PanelId)} className="min-h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-sm font-medium">{NAV_ITEMS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
          <main className={adminSurface}>
            {loading ? <div role="status" className="rounded-xl border border-black/10 bg-white p-5 text-sm text-black/55">Loading owner content…</div> : <fieldset disabled={busy} className="min-w-0 border-0 p-0">{renderPanel()}</fieldset>}
            {!loading && <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4 text-[10px] text-black/45"><span>{activeLabel} · {session.user.email}</span><a href="/admin/preview" className="inline-flex min-h-9 items-center gap-1.5 underline underline-offset-4"><CircleHelp size={12} /> Preview as visitor</a></footer>}
          </main>
        </div>
      </div>
    </div>
  );
}
