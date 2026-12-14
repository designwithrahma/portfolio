import { useEffect, useMemo, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { AlertCircle, Check, ImagePlus, LoaderCircle, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PortfolioDocument } from "@/cms/schema";
import { processImage } from "@/cms/imageProcessing";
import type { MediaAsset } from "./media";
import { findMediaReferences, uploadOptimizedImage } from "./media";

const control = "mt-1.5 min-h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-black/55";

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaLibrary({
  client,
  assets,
  draft,
  published,
  onReload,
}: {
  client: SupabaseClient;
  assets: MediaAsset[];
  draft: PortfolioDocument;
  published: PortfolioDocument | null;
  onReload: () => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(assets[0]?.id ?? null);
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [description, setDescription] = useState("");
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const selected = assets.find((asset) => asset.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) {
      setTitle(""); setAlt(""); setDescription(""); setFocalX(50); setFocalY(50);
      return;
    }
    setTitle(selected.title);
    setAlt(selected.alt_text);
    setDescription(selected.description);
    setFocalX(Math.round(selected.focal_x * 100));
    setFocalY(Math.round(selected.focal_y * 100));
  }, [selectedId, selected?.updated_at]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return assets;
    return assets.filter((asset) => `${asset.title} ${asset.alt_text} ${asset.description}`.toLowerCase().includes(needle));
  }, [assets, query]);

  const handleFiles = async (files: FileList | File[]) => {
    if (busy || !files.length) return;
    setBusy(true); setProgress(0); setMessage(""); setError("");
    try {
      for (const [index, file] of Array.from(files).entries()) {
        setMessage(`Optimizing ${file.name}…`);
        const processed = await processImage(file);
        const form = new FormData();
        form.append("image", new File([processed.image], "image.webp", { type: "image/webp" }));
        form.append("thumbnail", new File([processed.thumbnail], "thumbnail.webp", { type: "image/webp" }));
        form.append("title", file.name.replace(/\.[^.]+$/, "").slice(0, 140));
        form.append("altText", "");
        form.append("description", "");
        form.append("width", String(processed.width));
        form.append("height", String(processed.height));
        setMessage(`Uploading ${index + 1} of ${files.length}…`);
        const asset = await uploadOptimizedImage(client, form, (percent) => setProgress(percent));
        const id = (asset as { id?: string } | null)?.id;
        if (id) setSelectedId(id);
      }
      await onReload();
      setMessage(files.length === 1 ? "Image uploaded. It is private until a draft using it is published." : `${files.length} images uploaded. They remain private until published.`);
      setProgress(100);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed. Try a different file.");
    } finally {
      setBusy(false);
    }
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.currentTarget.files;
    if (files?.length) void handleFiles(files);
    event.currentTarget.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.dataTransfer.files.length) void handleFiles(event.dataTransfer.files);
  };

  const saveMetadata = async () => {
    if (!selected || busy) return;
    setBusy(true); setMessage(""); setError("");
    const { error: updateError } = await client.from("media_assets").update({
      title: title.trim().slice(0, 140),
      alt_text: alt.trim().slice(0, 300),
      description: description.trim().slice(0, 1000),
      focal_x: focalX / 100,
      focal_y: focalY / 100,
      updated_at: new Date().toISOString(),
    }).eq("id", selected.id);
    if (updateError) setError("Media details could not be saved. Your current file has not changed.");
    else {
      setMessage("Media details saved. Public content changes only after you publish the draft.");
      await onReload();
    }
    setBusy(false);
  };

  const deleteAsset = async () => {
    if (!selected || busy) return;
    const inDraft = findMediaReferences(draft, selected.id);
    const inPublished = published ? findMediaReferences(published, selected.id) : [];
    if (inDraft.length || inPublished.length) {
      setError("This image is still used by the draft or live portfolio. Reassign those references before deleting it.");
      return;
    }
    if (!window.confirm(`Permanently remove “${selected.title || "Untitled image"}”? Existing revisions are checked before deletion.`)) return;
    setBusy(true); setError(""); setMessage("");
    const { data, error: deleteError } = await client.functions.invoke("delete-image", { body: { id: selected.id } });
    if (deleteError) setError(deleteError.message || "Image deletion failed. The media record was kept.");
    else if (data?.error) setError(data.error);
    else {
      setMessage("Unused image removed.");
      setSelectedId(null);
      await onReload();
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby="media-heading" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Owner library</p>
          <h1 id="media-heading" className="mt-1 text-2xl font-semibold tracking-tight">Media Library</h1>
          <p className="mt-1 text-sm text-black/60">JPEG, PNG and WebP are optimized to WebP. Draft files stay private until a successful publish.</p>
        </div>
        <button type="button" onClick={() => void onReload()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-black/15 bg-white px-3 text-sm font-medium hover:bg-black/[.03]">
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      <div
        onDragOver={(event) => { event.preventDefault(); }}
        onDrop={onDrop}
        className="rounded-xl border border-dashed border-black/25 bg-white/65 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-black/[.05]"><UploadCloud size={18} /></div>
            <div>
              <p className="text-sm font-semibold">Add images</p>
              <p className="mt-1 text-xs leading-5 text-black/55">Drop files here or select from your device. Uploads are limited to 10 MB after optimization.</p>
            </div>
          </div>
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="min-h-11 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white disabled:opacity-55">
            Choose images
          </button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onFileChange} className="sr-only" aria-label="Upload portfolio images" />
        </div>
        {busy && (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="flex items-center justify-between gap-3 text-xs text-black/60"><span className="inline-flex items-center gap-2"><LoaderCircle size={14} className="animate-spin" />{message}</span><span>{progress}%</span></div>
            <progress className="mt-2 h-2 w-full accent-black" value={progress} max={100} aria-label="Image upload progress" />
          </div>
        )}
      </div>

      {error && <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-900/10 bg-red-50 p-3 text-sm text-red-900"><AlertCircle className="mt-0.5 shrink-0" size={15} />{error}</p>}
      {message && !busy && <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-900/10 bg-emerald-50 p-3 text-sm text-emerald-900"><Check className="mt-0.5 shrink-0" size={15} />{message}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,.8fr)]">
        <section className="min-w-0 rounded-xl border border-black/10 bg-white p-3 sm:p-4" aria-label="Uploaded images">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold">{assets.length} {assets.length === 1 ? "asset" : "assets"}</p>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search media" aria-label="Search media" className="min-h-10 w-full max-w-[240px] rounded-lg border border-black/15 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-black/55" />
          </div>
          {filtered.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
              {filtered.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  aria-pressed={asset.id === selectedId}
                  onClick={() => setSelectedId(asset.id)}
                  className={`min-w-0 rounded-lg border p-1.5 text-left transition-colors ${asset.id === selectedId ? "border-black bg-black/[.04]" : "border-black/10 hover:border-black/25"}`}
                >
                  {asset.thumbnailUrl ? <img src={asset.thumbnailUrl} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-md bg-black/5 object-cover" /> : <span className="grid aspect-[4/3] place-items-center rounded-md bg-black/5"><ImagePlus size={20} /></span>}
                  <span className="mt-1.5 block truncate text-xs font-medium">{asset.title || "Untitled image"}</span>
                  <span className="mt-0.5 block text-[10px] text-black/50">{asset.width} × {asset.height} · {formatBytes(asset.byte_size)}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid min-h-44 place-items-center rounded-lg bg-black/[.025] p-5 text-center">
              <div><ImagePlus className="mx-auto text-black/35" size={22} /><p className="mt-2 text-sm font-medium">{assets.length ? "No matching images" : "No uploaded images yet"}</p><p className="mt-1 text-xs text-black/50">Use the upload area above to add approved portfolio assets.</p></div>
            </div>
          )}
        </section>

        {selected ? (
          <section className="min-w-0 rounded-xl border border-black/10 bg-white p-4" aria-label="Media details">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-xs text-black/50">Image details</p><h2 className="mt-1 truncate text-lg font-semibold">{selected.title || "Untitled image"}</h2></div>
              <button type="button" disabled={busy} onClick={() => void deleteAsset()} aria-label={`Remove ${selected.title || "selected image"}`} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-black/10 text-black/60 hover:bg-red-50 hover:text-red-800 disabled:opacity-45"><Trash2 size={16} /></button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <figure className="min-w-0"><div className="aspect-video overflow-hidden rounded-lg bg-black/5"><img src={selected.previewUrl} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${focalX}% ${focalY}%` }} /></div><figcaption className="mt-1 text-[10px] text-black/50">Wide / desktop</figcaption></figure>
              <figure className="min-w-0"><div className="mx-auto aspect-[3/4] max-h-[130px] overflow-hidden rounded-lg bg-black/5"><img src={selected.previewUrl} alt="" className="h-full w-full object-cover" style={{ objectPosition: `${focalX}% ${focalY}%` }} /></div><figcaption className="mt-1 text-center text-[10px] text-black/50">Portrait / mobile</figcaption></figure>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium">Media title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} className={control} /></label>
              <label className="block text-xs font-medium">Alt text<input value={alt} onChange={(event) => setAlt(event.target.value)} maxLength={300} className={control} placeholder="Describe the image, or leave empty if decorative" /></label>
              <label className="block text-xs font-medium">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={2} className={`${control} py-2`} /></label>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block text-xs font-medium">Focal point · horizontal {focalX}%<input type="range" min="0" max="100" value={focalX} onChange={(event) => setFocalX(Number(event.target.value))} className="mt-2 min-h-11 w-full accent-black" /></label>
                <label className="block text-xs font-medium">Focal point · vertical {focalY}%<input type="range" min="0" max="100" value={focalY} onChange={(event) => setFocalY(Number(event.target.value))} className="mt-2 min-h-11 w-full accent-black" /></label>
              </div>
              <p className="text-[11px] leading-5 text-black/50">Focal point changes guide object-fit crops in the portfolio. Original pixels keep their aspect ratio; a separate optimized thumbnail is stored for the library.</p>
              <button type="button" disabled={busy} onClick={() => void saveMetadata()} className="min-h-11 w-full rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white disabled:opacity-55">Save media details</button>
              <div className="rounded-lg bg-black/[.035] p-3">
                <p className="text-xs font-semibold">Where this image is used</p>
                {(() => {
                  const current = findMediaReferences(draft, selected.id);
                  const live = published ? findMediaReferences(published, selected.id) : [];
                  const usages = [...current.map((use) => `Draft: ${use}`), ...live.map((use) => `Published: ${use}`)];
                  return usages.length ? <ul className="mt-2 space-y-1 text-xs text-black/60">{usages.map((use) => <li key={use} className="break-words">{use}</li>)}</ul> : <p className="mt-1 text-xs text-black/55">Not currently referenced. This file is private unless a published page uses it.</p>;
                })()}
              </div>
              <p className="text-[10px] leading-4 text-black/45">Upload again to replace an image. A new media ID is created so the current published version does not change before you publish.</p>
            </div>
          </section>
        ) : (
          <section className="grid min-h-52 place-items-center rounded-xl border border-dashed border-black/15 bg-white p-5 text-center text-sm text-black/50">Choose an image to edit its alt text, description, focal point, and usage.</section>
        )}
      </div>
    </section>
  );
}
