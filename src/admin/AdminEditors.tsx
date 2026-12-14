import { useEffect, useMemo, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import type {
  AboutEntry,
  BlockType,
  ContentBlock,
  ContentItem,
  ContentPage,
  PortfolioDocument,
  ProjectContent,
  ProjectMedia,
  ServiceCategoryContent,
  ServiceContent,
  Visibility,
} from "@/cms/schema";
import { readTextList } from "@/cms/schema";
import type { MediaAsset } from "./media";
import { supabase } from "@/cms/supabase";

const inputClass = "mt-1.5 min-h-11 w-full rounded-lg border border-black/15 bg-white px-3 text-base text-[#222225] outline-none focus-visible:ring-2 focus-visible:ring-black/55";
const textAreaClass = "mt-1.5 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-[15px] leading-6 text-[#222225] outline-none focus-visible:ring-2 focus-visible:ring-black/55";
const panelClass = "rounded-xl border border-black/10 bg-white p-4 sm:p-5";

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-xs font-semibold text-black/75">{label}{hint && <span className="ml-1 font-normal text-black/45">{hint}</span>}{children}</label>;
}

function TextInput({ label, value, onChange, placeholder, type = "text", maxLength = 500, hint }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: string; maxLength?: number; hint?: string;
}) {
  return <Field label={label} hint={hint}><input type={type} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={inputClass} /></Field>;
}

function TextArea({ label, value, onChange, placeholder, rows = 4, hint }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number; hint?: string;
}) {
  return <Field label={label} hint={hint}><textarea value={value} rows={rows} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={textAreaClass} /></Field>;
}

function VisibilitySelect({ value, onChange }: { value: Visibility; onChange: (value: Visibility) => void }) {
  return <select value={value} onChange={(event) => onChange(event.target.value as Visibility)} className={inputClass} aria-label="Content visibility">
    <option value="draft">Draft · private</option>
    <option value="review">Needs owner review</option>
    <option value="published">Visible after publish</option>
    <option value="archived">Archived</option>
  </select>;
}

function MediaField({ label, value, alt, assets, onChange, onAltChange, hint }: {
  label: string;
  value: string;
  alt?: string;
  assets: MediaAsset[];
  onChange: (value: string, asset?: MediaAsset) => void;
  onAltChange?: (value: string) => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = /^media:\/\/([0-9a-f-]{36})$/i.exec(value)?.[1];
  const selected = assets.find((asset) => asset.id === id);
  const preview = selected?.previewUrl || (value && !value.startsWith("media://") ? value : "");
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold text-black/75">{label}</span>{hint && <span className="text-[10px] text-black/45">{hint}</span>}</div>
      {preview ? <div className="aspect-[16/7] max-h-44 overflow-hidden rounded-lg bg-black/[.04]"><img src={preview} alt={alt ?? ""} className="h-full w-full object-cover" style={{ objectPosition: `${(selected?.focal_x ?? 0.5) * 100}% ${(selected?.focal_y ?? 0.5) * 100}%` }} /></div> : <div className="grid aspect-[16/7] max-h-44 place-items-center rounded-lg bg-black/[.04] text-xs text-black/45">No image selected</div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="min-h-11 rounded-lg border border-black/15 bg-white px-3 text-xs font-semibold hover:bg-black/[.03]">{open ? "Close image picker" : "Choose from Media Library"}</button>
        {value && <button type="button" onClick={() => onChange("")} className="min-h-11 rounded-lg px-3 text-xs font-medium text-black/55 underline underline-offset-4">Remove image</button>}
      </div>
      {open && <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto rounded-lg border border-black/10 bg-black/[.025] p-2">
        {assets.length ? assets.map((asset) => <button key={asset.id} type="button" onClick={() => { onChange(`media://${asset.id}`, asset); if (onAltChange && !alt) onAltChange(asset.alt_text); setOpen(false); }} className={`min-w-0 rounded-lg border bg-white p-1 text-left ${asset.id === id ? "border-black" : "border-black/10 hover:border-black/35"}`}>
          <img src={asset.thumbnailUrl || asset.previewUrl} alt="" className="aspect-[4/3] w-full rounded object-cover" />
          <span className="mt-1 block truncate text-[10px]">{asset.title || "Untitled"}</span>
        </button>) : <p className="col-span-full p-3 text-xs text-black/55">No media uploaded. Open the Media Library to add an image first.</p>}
      </div>}
      {onAltChange && <TextInput label="Alt text" value={alt ?? ""} onChange={onAltChange} placeholder="Describe the image, or leave blank if decorative" maxLength={300} />}
    </div>
  );
}

function ReadListField({ label, value, onChange, hint }: { label: string; value: string[]; onChange: (value: string[]) => void; hint?: string }) {
  return <TextArea label={label} hint={hint ?? "One item per line"} value={value.join("\n")} onChange={(next) => onChange(readTextList(next))} rows={4} />;
}

export function OverviewPanel({ document, published, mediaCount, lastUpdated, publishedVersion, onNavigate }: {
  document: PortfolioDocument; published: PortfolioDocument | null; mediaCount: number; lastUpdated: string; publishedVersion: number; onNavigate: (panel: string) => void;
}) {
  const publishedProjects = published?.projects.filter((project) => project.visibility === "published").length ?? 0;
  const draftProjects = document.projects.filter((project) => project.visibility === "draft" || project.visibility === "review").length;
  const visibleSections = document.pages.filter((page) => page.visibility === "published").length;
  const reviewQueue = document.about.experience.filter((entry) => entry.visibility === "review").length + document.about.education.filter((entry) => entry.visibility === "review").length;
  const incompleteProjects = document.projects.filter((project) => !project.summary.trim() || !project.cover.trim()).length;
  const stats = [
    { label: "Published projects", value: publishedProjects, action: "projects" },
    { label: "Draft / review", value: draftProjects, action: "projects" },
    { label: "Published pages", value: visibleSections, action: "pages" },
    { label: "Media assets", value: mediaCount, action: "media" },
  ];
  return (
    <section className="space-y-5" aria-labelledby="overview-heading">
      <header><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Owner workspace</p><h1 id="overview-heading" className="mt-1 text-2xl font-semibold tracking-tight">Overview</h1><p className="mt-1 text-sm text-black/60">Review the content stored in this CMS, then preview and publish when it is ready.</p></header>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {stats.map((stat) => <button key={stat.label} onClick={() => onNavigate(stat.action)} className={`${panelClass} min-h-28 text-left transition-colors hover:border-black/25`}><span className="text-xs text-black/55">{stat.label}</span><span className="mt-2 block text-3xl font-semibold tabular-nums">{stat.value}</span></button>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <section className={panelClass}>
          <h2 className="text-sm font-semibold">Publishing status</h2>
          <p className="mt-2 text-sm leading-6 text-black/60">{published ? `Live snapshot · version ${publishedVersion} · last published ${new Date(lastUpdated).toLocaleString()}` : "No CMS snapshot has been published yet. The public portfolio continues using its bundled content."}</p>
          <p className="mt-3 text-xs leading-5 text-black/50">Edits stay private in the draft until you publish. Saved drafts and published revisions are available under Publishing history.</p>
          <div className="mt-4 flex flex-wrap gap-2"><button onClick={() => onNavigate("projects")} className="min-h-11 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white">Manage projects</button><button onClick={() => onNavigate("media")} className="min-h-11 rounded-lg border border-black/15 px-4 text-sm font-semibold">Upload image</button><button onClick={() => onNavigate("about")} className="min-h-11 rounded-lg border border-black/15 px-4 text-sm font-semibold">Edit About</button></div>
        </section>
        <section className={panelClass}>
          <h2 className="text-sm font-semibold">Needs attention</h2>
          <ul className="mt-3 space-y-2 text-sm text-black/65">
            {reviewQueue > 0 && <li className="flex items-start justify-between gap-3 border-b border-black/[.06] pb-2"><span>{reviewQueue} experience or education entries await owner verification; they are not included in the CMS public projection.</span><button onClick={() => onNavigate("about")} className="shrink-0 underline underline-offset-4">Review</button></li>}
            {incompleteProjects > 0 && <li className="flex items-start justify-between gap-3 border-b border-black/[.06] pb-2"><span>{incompleteProjects} project{incompleteProjects === 1 ? "" : "s"} have an empty summary or cover reference.</span><button onClick={() => onNavigate("projects")} className="shrink-0 underline underline-offset-4">Check</button></li>}
            {!reviewQueue && !incompleteProjects && <li className="rounded-lg bg-black/[.035] p-3 text-xs">No incomplete content checks found in the current draft.</li>}
          </ul>
          <p className="mt-3 text-[11px] text-black/45">Stored data only. Content wording and external links are not independently verified.</p>
        </section>
      </div>
    </section>
  );
}

function ProjectForm({ project, assets, onChange, onDelete }: {
  project: ProjectContent; assets: MediaAsset[]; onChange: (patch: Partial<ProjectContent>) => void; onDelete: () => void;
}) {
  const set = <K extends keyof ProjectContent>(key: K, value: ProjectContent[K]) => onChange({ [key]: value } as Partial<ProjectContent>);
  const patchDetails = (patch: Partial<ProjectContent["details"]>) => set("details", { ...project.details, ...patch });
  const patchLinks = (patch: Partial<ProjectContent["links"]>) => set("links", { ...project.links, ...patch });
  const patchGallery = (index: number, patch: Partial<ProjectMedia>) => set("gallery", project.gallery.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  const moveGallery = (index: number, direction: -1 | 1) => {
    const next = [...project.gallery];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set("gallery", next);
  };
  return (
    <div className="space-y-4">
      <section className={panelClass}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Project information</h2><p className="mt-1 text-xs text-black/55">Fields are optional unless noted. Existing source content is retained in this draft.</p></div><button type="button" onClick={onDelete} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-900/15 px-3 text-xs font-semibold text-red-900 hover:bg-red-50"><Trash2 size={14} /> Remove from draft</button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextInput label="Project title" value={project.title} onChange={(v) => set("title", v)} />
          <TextInput label="Short title" value={project.shortTitle} onChange={(v) => set("shortTitle", v)} />
          <TextInput label="Slug" value={project.slug} onChange={(v) => set("slug", slugify(v))} hint="lowercase / hyphens" />
          <TextInput label="Category" value={project.category} onChange={(v) => set("category", v)} />
          <TextInput label="Platform" value={project.platform} onChange={(v) => set("platform", v)} placeholder="Optional" />
          <TextInput label="Year / date" value={project.year} onChange={(v) => set("year", v)} />
          <TextInput label="Role" value={project.role} onChange={(v) => set("role", v)} />
          <TextInput label="Development status" value={project.developmentStatus} onChange={(v) => set("developmentStatus", v)} placeholder="Leave blank if not confirmed" />
          <TextInput label="Release status" value={project.releaseStatus} onChange={(v) => set("releaseStatus", v)} placeholder="Leave blank if not confirmed" />
          <Field label="Project type"><select value={project.kind} onChange={(e) => set("kind", e.target.value as ProjectContent["kind"])} className={inputClass}><option value="product">Product</option><option value="experiment">Experiment</option></select></Field>
          <Field label="Visibility"><VisibilitySelect value={project.visibility} onChange={(v) => set("visibility", v)} /></Field>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={project.featured} onChange={(e) => set("featured", e.target.checked)} className="h-4 w-4 accent-black" /> Feature this project</label>
          <TextInput label="Display order" type="number" value={String(project.displayOrder)} onChange={(v) => set("displayOrder", Number(v) || 0)} />
        </div>
        <div className="mt-3 space-y-3"><TextArea label="Short description" value={project.summary} onChange={(v) => set("summary", v)} rows={3} /><TextArea label="Full description" value={project.description} onChange={(v) => set("description", v)} rows={7} hint="Plain text; line breaks are preserved." /></div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><ReadListField label="Technologies" value={project.technologies} onChange={(v) => set("technologies", v)} /><ReadListField label="Services / responsibilities" value={project.services} onChange={(v) => set("services", v)} /></div>
      </section>

      <section className={panelClass}>
        <h2 className="text-base font-semibold">Project imagery</h2>
        <p className="mt-1 text-xs leading-5 text-black/55">Selecting a new uploaded image changes this draft only. Existing published media remains in place until publish succeeds.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <MediaField label="Cover image" value={project.cover} alt={project.coverAlt} assets={assets} onChange={(value, asset) => { set("cover", value); if (asset) { set("coverAlt", asset.alt_text); set("coverFocalX", asset.focal_x); set("coverFocalY", asset.focal_y); } }} onAltChange={(v) => set("coverAlt", v)} />
          <MediaField label="Project icon" value={project.icon} assets={assets} onChange={(value) => set("icon", value)} hint="Optional" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><TextInput label="Cover focal point · X" type="number" value={String(Math.round(project.coverFocalX * 100))} onChange={(v) => set("coverFocalX", Math.max(0, Math.min(100, Number(v) || 0)) / 100)} hint="0–100%" /><TextInput label="Cover focal point · Y" type="number" value={String(Math.round(project.coverFocalY * 100))} onChange={(v) => set("coverFocalY", Math.max(0, Math.min(100, Number(v) || 0)) / 100)} hint="0–100%" /></div>
        <div className="mt-5 flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Gallery</h3><p className="mt-1 text-xs text-black/50">Add screenshots, captions and useful alt text.</p></div><button type="button" onClick={() => set("gallery", [...project.gallery, { src: "", alt: "", caption: "", focalX: 0.5, focalY: 0.5 }])} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-semibold"><Plus size={14} /> Add image</button></div>
        <div className="mt-3 space-y-3">
          {project.gallery.map((image, index) => <div key={`${project.id}-gallery-${index}`} className="rounded-lg border border-black/10 p-3">
            <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold">Gallery image {index + 1}</p><div className="flex gap-1"><button type="button" disabled={index === 0} onClick={() => moveGallery(index, -1)} aria-label={`Move gallery image ${index + 1} up`} className="grid h-10 w-10 place-items-center rounded-lg border border-black/10 disabled:opacity-35"><ArrowUp size={14} /></button><button type="button" disabled={index === project.gallery.length - 1} onClick={() => moveGallery(index, 1)} aria-label={`Move gallery image ${index + 1} down`} className="grid h-10 w-10 place-items-center rounded-lg border border-black/10 disabled:opacity-35"><ArrowDown size={14} /></button><button type="button" onClick={() => set("gallery", project.gallery.filter((_, i) => i !== index))} aria-label={`Remove gallery image ${index + 1}`} className="grid h-10 w-10 place-items-center rounded-lg border border-black/10 text-red-800"><Trash2 size={14} /></button></div></div>
            <div className="mt-2"><MediaField label="Image" value={image.src} alt={image.alt} assets={assets} onChange={(value, asset) => patchGallery(index, { src: value, ...(asset ? { alt: asset.alt_text, focalX: asset.focal_x, focalY: asset.focal_y } : {}) })} onAltChange={(v) => patchGallery(index, { alt: v })} /></div>
            <div className="mt-3"><TextInput label="Caption" value={image.caption ?? ""} onChange={(v) => patchGallery(index, { caption: v })} /></div>
          </div>)}
          {!project.gallery.length && <p className="rounded-lg bg-black/[.03] p-3 text-xs text-black/50">No gallery images. This is fine for projects without approved screenshots.</p>}
        </div>
      </section>

      <section className={panelClass}>
        <h2 className="text-base font-semibold">Links and case-study details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextInput label="Live website" type="url" value={project.links.live} onChange={(v) => patchLinks({ live: v })} placeholder="https://…" />
          <TextInput label="Repository" type="url" value={project.links.repository} onChange={(v) => patchLinks({ repository: v })} placeholder="https://…" />
          <TextInput label="Android / store link" type="url" value={project.links.android} onChange={(v) => patchLinks({ android: v })} placeholder="Optional" />
          <TextInput label="Documentation" type="url" value={project.links.documentation} onChange={(v) => patchLinks({ documentation: v })} placeholder="Optional" />
          <TextInput label="Case study URL" type="url" value={project.links.caseStudy} onChange={(v) => patchLinks({ caseStudy: v })} placeholder="Optional" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><TextArea label="Problem" value={project.details.problem} onChange={(v) => patchDetails({ problem: v })} rows={3} /><TextArea label="Solution" value={project.details.solution} onChange={(v) => patchDetails({ solution: v })} rows={3} /><TextArea label="Challenges" value={project.details.challenges} onChange={(v) => patchDetails({ challenges: v })} rows={3} /><TextArea label="Outcome" value={project.details.outcome} onChange={(v) => patchDetails({ outcome: v })} rows={3} /><TextArea label="Technical approach" value={project.details.technicalApproach} onChange={(v) => patchDetails({ technicalApproach: v })} rows={3} /><ReadListField label="Features" value={project.details.features} onChange={(v) => patchDetails({ features: v })} /></div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><TextArea label="Owner-only notes" hint="Never shown publicly" value={project.details.ownerNotes} onChange={(v) => patchDetails({ ownerNotes: v })} rows={3} /><TextArea label="Verification / attribution notes" hint="Never shown publicly" value={project.details.verificationNotes} onChange={(v) => patchDetails({ verificationNotes: v })} rows={3} /></div>
      </section>
    </div>
  );
}

export function ProjectsPanel({ document, setDocument, assets }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>>; assets: MediaAsset[] }) {
  const projects = useMemo(() => [...document.projects].sort((a, b) => a.displayOrder - b.displayOrder), [document.projects]);
  const [selectedId, setSelectedId] = useState<string | null>(projects[0]?.id ?? null);
  const selected = projects.find((project) => project.id === selectedId) ?? projects[0] ?? null;
  const update = (id: string, patch: Partial<ProjectContent>) => setDocument((current) => ({ ...current, projects: current.projects.map((project) => project.id === id ? { ...project, ...patch } : project) }));
  const createProject = () => {
    const id = newId("project");
    const newProject: ProjectContent = {
      id, title: "New project", shortTitle: "New project", slug: `new-project-${id.slice(-4)}`,
      summary: "", description: "", category: "", kind: "product", platform: "", technologies: [], services: [], role: "", year: "",
      developmentStatus: "", releaseStatus: "", featured: false, displayOrder: document.projects.length, visibility: "draft",
      icon: "", cover: "", coverAlt: "", coverFocalX: 0.5, coverFocalY: 0.5, gallery: [], mobileScreens: [],
      links: { live: "", repository: "", android: "", documentation: "", caseStudy: "", custom: [] },
      details: { problem: "", solution: "", features: [], technicalApproach: "", challenges: "", outcome: "", ownerNotes: "", verificationNotes: "" },
    };
    setDocument((current) => ({ ...current, projects: [...current.projects, newProject] }));
    setSelectedId(id);
  };
  const duplicateProject = () => {
    if (!selected) return;
    const id = newId("project");
    const newTitle = `${selected.title} copy`;
    let slug = slugify(`${selected.slug}-copy`);
    let suffix = 2;
    while (document.projects.some((project) => project.slug === slug)) slug = `${slugify(`${selected.slug}-copy`)}-${suffix++}`;
    const duplicate = structuredClone({ ...selected, id, title: newTitle, shortTitle: newTitle, slug, displayOrder: document.projects.length, visibility: "draft" as const });
    setDocument((current) => ({ ...current, projects: [...current.projects, duplicate] }));
    setSelectedId(id);
  };
  const deleteProject = () => {
    if (!selected || !window.confirm(`Remove “${selected.title}” from the saved draft? The currently published project will stay visible until a new version is published.`)) return;
    setDocument((current) => ({ ...current, projects: current.projects.filter((project) => project.id !== selected.id) }));
    setSelectedId(projects.find((project) => project.id !== selected.id)?.id ?? null);
  };
  const moveProject = (direction: -1 | 1) => {
    if (!selected) return;
    const index = projects.findIndex((project) => project.id === selected.id);
    const next = [...projects];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDocument((current) => ({ ...current, projects: next.map((project, order) => ({ ...project, displayOrder: order })) }));
  };
  return (
    <section className="space-y-4" aria-labelledby="projects-heading">
      <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Portfolio content</p><h1 id="projects-heading" className="mt-1 text-2xl font-semibold tracking-tight">Projects</h1><p className="mt-1 text-sm text-black/60">Create, update, duplicate, order, archive, or remove case studies.</p></div><button onClick={createProject} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white"><Plus size={15} /> Add project</button></header>
      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
        <aside className={`${panelClass} h-fit`} aria-label="Project list"><p className="text-xs font-semibold text-black/50">{projects.length} projects in draft</p><div className="mt-3 space-y-1.5">{projects.map((project) => <button key={project.id} onClick={() => setSelectedId(project.id)} aria-current={selected?.id === project.id ? "true" : undefined} className={`w-full rounded-lg border px-3 py-2.5 text-left ${selected?.id === project.id ? "border-black bg-black/[.04]" : "border-transparent hover:border-black/10 hover:bg-black/[.025]"}`}><span className="block truncate text-sm font-semibold">{project.title || "Untitled project"}</span><span className="mt-1 block text-[10px] text-black/50">{project.visibility} · {project.category || "No category"}</span></button>)}</div></aside>
        {selected ? <div className="min-w-0"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-white p-3"><div className="flex gap-1.5"><button onClick={() => moveProject(-1)} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-black/10" aria-label="Move project up"><ArrowUp size={14} /></button><button onClick={() => moveProject(1)} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-black/10" aria-label="Move project down"><ArrowDown size={14} /></button><button onClick={duplicateProject} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/10 px-3 text-xs font-semibold"><Copy size={14} /> Duplicate</button></div><span className="rounded-full bg-black/[.045] px-3 py-2 text-[10px] font-medium text-black/60">{selected.visibility}</span></div><ProjectForm key={selected.id} project={selected} assets={assets} onChange={(patch) => update(selected.id, patch)} onDelete={deleteProject} /></div> : <div className={`${panelClass} grid min-h-52 place-items-center text-center text-sm text-black/55`}>No projects in this draft. Add a project to begin.</div>}
      </div>
    </section>
  );
}

function EntryList({ label, entries, onChange }: { label: string; entries: AboutEntry[]; onChange: (entries: AboutEntry[]) => void }) {
  const add = () => onChange([...entries, { id: newId("entry"), period: "", title: "", organization: "", location: "", description: "", visibility: "review", verificationNote: "Please verify before publishing." }]);
  return <section className={`${panelClass} space-y-3`}><div className="flex items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">{label}</h3><p className="mt-1 text-[11px] text-black/50">Review entries are private until explicitly marked visible and published.</p></div><button onClick={add} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-semibold"><Plus size={14} /> Add</button></div>
    {entries.map((entry, index) => <details key={entry.id} className="rounded-lg border border-black/10 p-3" open={entries.length === 1}><summary className="cursor-pointer text-sm font-semibold">{entry.title || `Entry ${index + 1}`} <span className="ml-1 text-xs font-normal text-black/45">· {entry.visibility}</span></summary><div className="mt-3 grid gap-3 sm:grid-cols-2"><TextInput label="Period" value={entry.period} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, period: v } : item))} /><TextInput label="Title / qualification" value={entry.title} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, title: v } : item))} /><TextInput label="Organization" value={entry.organization} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, organization: v } : item))} /><TextInput label="Location" value={entry.location} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, location: v } : item))} /><div className="sm:col-span-2"><TextArea label="Description" value={entry.description} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, description: v } : item))} rows={3} /></div><Field label="Visibility"><VisibilitySelect value={entry.visibility} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, visibility: v } : item))} /></Field><TextInput label="Review note" value={entry.verificationNote} onChange={(v) => onChange(entries.map((item) => item.id === entry.id ? { ...item, verificationNote: v } : item))} hint="Owner only" /></div><button onClick={() => onChange(entries.filter((item) => item.id !== entry.id))} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs text-red-800 hover:bg-red-50"><Trash2 size={13} /> Remove entry from draft</button></details>)}
    {!entries.length && <p className="rounded-lg bg-black/[.03] p-3 text-xs text-black/55">No entries. Add only information the owner is ready to publish.</p>}
  </section>;
}

export function AboutPanel({ document, setDocument, assets }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>>; assets: MediaAsset[] }) {
  const updateAbout = (patch: Partial<PortfolioDocument["about"]>) => setDocument((current) => ({ ...current, about: { ...current.about, ...patch } }));
  return <section className="space-y-4" aria-labelledby="about-heading">
    <header><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Profile</p><h1 id="about-heading" className="mt-1 text-2xl font-semibold tracking-tight">About</h1><p className="mt-1 text-sm text-black/60">Edit the public introduction, skills, profile image, experience, and education.</p></header>
    <section className={panelClass}><h2 className="text-base font-semibold">Profile information</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><TextInput label="Display name" value={document.about.displayName} onChange={(v) => updateAbout({ displayName: v })} /><TextInput label="Headline" value={document.about.headline} onChange={(v) => updateAbout({ headline: v })} /></div><div className="mt-3 space-y-3"><TextArea label="Short introduction" value={document.about.introduction} onChange={(v) => updateAbout({ introduction: v })} rows={4} /><TextArea label="Full biography" value={document.about.biography} onChange={(v) => updateAbout({ biography: v })} rows={7} /></div><div className="mt-4 grid gap-4 lg:grid-cols-2"><MediaField label="Profile image" value={document.about.profilePhoto} alt={document.about.profilePhotoAlt} assets={assets} onChange={(value, asset) => updateAbout({ profilePhoto: value, ...(asset ? { profilePhotoAlt: asset.alt_text, profileFocalX: asset.focal_x, profileFocalY: asset.focal_y } : {}) })} onAltChange={(value) => updateAbout({ profilePhotoAlt: value })} /><div className="grid content-start gap-3"><TextInput label="Image focal point · X" type="number" value={String(Math.round(document.about.profileFocalX * 100))} onChange={(v) => updateAbout({ profileFocalX: Math.max(0, Math.min(100, Number(v) || 0)) / 100 })} /><TextInput label="Image focal point · Y" type="number" value={String(Math.round(document.about.profileFocalY * 100))} onChange={(v) => updateAbout({ profileFocalY: Math.max(0, Math.min(100, Number(v) || 0)) / 100 })} /></div></div></section>
    <section className={`${panelClass} grid gap-3 sm:grid-cols-3`}><ReadListField label="Design skills" value={document.about.skills.design} onChange={(v) => updateAbout({ skills: { ...document.about.skills, design: v } })} /><ReadListField label="Development skills" value={document.about.skills.development} onChange={(v) => updateAbout({ skills: { ...document.about.skills, development: v } })} /><ReadListField label="Tools" value={document.about.skills.tools} onChange={(v) => updateAbout({ skills: { ...document.about.skills, tools: v } })} /></section>
    <EntryList label="Experience" entries={document.about.experience} onChange={(experience) => updateAbout({ experience })} />
    <EntryList label="Education" entries={document.about.education} onChange={(education) => updateAbout({ education })} />
  </section>;
}

function ServiceEditor({ category, onChange, onDelete }: { category: ServiceCategoryContent; onChange: (category: ServiceCategoryContent) => void; onDelete: () => void }) {
  const updateService = (id: string, patch: Partial<ServiceContent>) => onChange({ ...category, services: category.services.map((service) => service.id === id ? { ...service, ...patch } : service) });
  const addService = () => onChange({ ...category, services: [...category.services, { id: newId("service"), title: "New service", shortDescription: "", description: "", categoryId: category.id, categoryTitle: category.title, categoryTagline: category.tagline, categoryIcon: category.icon, icon: category.icon, deliverables: [], pricingNote: "", action: "contact", actionLabel: "Request this", featured: false, displayOrder: category.services.length, visibility: "draft" }] });
  return <details className="rounded-xl border border-black/10 bg-white p-4" open><summary className="cursor-pointer text-base font-semibold">{category.title || "Untitled category"}<span className="ml-2 text-xs font-normal text-black/50">{category.visibility} · {category.services.length} services</span></summary>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><TextInput label="Category title" value={category.title} onChange={(title) => onChange({ ...category, title })} /><TextInput label="Category icon name" value={category.icon} onChange={(icon) => onChange({ ...category, icon })} hint="Existing app icon key" /><TextInput label="Category tagline" value={category.tagline} onChange={(tagline) => onChange({ ...category, tagline })} /><Field label="Category visibility"><VisibilitySelect value={category.visibility} onChange={(visibility) => onChange({ ...category, visibility })} /></Field></div>
    <div className="mt-4 flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Services</h3><button onClick={addService} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-semibold"><Plus size={14} /> Add service</button></div>
    <div className="mt-3 space-y-2">{category.services.map((service, index) => <details key={service.id} className="rounded-lg border border-black/10 p-3"><summary className="cursor-pointer text-sm font-semibold">{service.title || `Service ${index + 1}`} <span className="ml-1 text-xs font-normal text-black/45">· {service.visibility}</span></summary><div className="mt-3 grid gap-3 sm:grid-cols-2"><TextInput label="Service name" value={service.title} onChange={(title) => updateService(service.id, { title })} /><TextInput label="Icon name" value={service.icon} onChange={(icon) => updateService(service.id, { icon })} /><TextArea label="Short description" value={service.shortDescription} onChange={(shortDescription) => updateService(service.id, { shortDescription })} rows={3} /><TextArea label="Detailed description" value={service.description} onChange={(description) => updateService(service.id, { description })} rows={3} /><ReadListField label="Deliverables" value={service.deliverables} onChange={(deliverables) => updateService(service.id, { deliverables })} /><TextInput label="Price / timing note" value={service.pricingNote} onChange={(pricingNote) => updateService(service.id, { pricingNote })} placeholder="Optional" /><Field label="Action"><select value={service.action} onChange={(event) => updateService(service.id, { action: event.target.value as ServiceContent["action"] })} className={inputClass}><option value="contact">Contact</option><option value="estimate">Estimator</option><option value="showcase">Showcase</option></select></Field><TextInput label="Action label" value={service.actionLabel} onChange={(actionLabel) => updateService(service.id, { actionLabel })} /><Field label="Visibility"><VisibilitySelect value={service.visibility} onChange={(visibility) => updateService(service.id, { visibility })} /></Field><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={service.featured} onChange={(e) => updateService(service.id, { featured: e.target.checked })} className="h-4 w-4 accent-black" /> Featured</label></div><button onClick={() => onChange({ ...category, services: category.services.filter((item) => item.id !== service.id) })} className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs text-red-800"><Trash2 size={13} /> Remove service</button></details>)}</div>
    <button onClick={onDelete} className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs text-red-800 hover:bg-red-50"><Trash2 size={13} /> Remove category</button>
  </details>;
}

export function ServicesPanel({ document, setDocument }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>> }) {
  const categories = [...document.services].sort((a, b) => a.displayOrder - b.displayOrder);
  const update = (index: number, category: ServiceCategoryContent) => setDocument((current) => ({ ...current, services: current.services.map((entry) => entry.id === categories[index].id ? category : entry) }));
  const add = () => {
    const id = newId("category");
    setDocument((current) => ({ ...current, services: [...current.services, { id, title: "New service category", tagline: "", icon: "", displayOrder: current.services.length, visibility: "draft", services: [] }] }));
  };
  return <section className="space-y-4" aria-labelledby="services-heading"><header className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Offerings</p><h1 id="services-heading" className="mt-1 text-2xl font-semibold tracking-tight">Services</h1><p className="mt-1 text-sm text-black/60">Manage service categories, descriptions, deliverables, and contact actions.</p></div><button onClick={add} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white"><Plus size={15} /> Add category</button></header>
    {categories.map((category, index) => <ServiceEditor key={category.id} category={category} onChange={(next) => update(index, next)} onDelete={() => setDocument((current) => ({ ...current, services: current.services.filter((item) => item.id !== category.id) }))} />)}
    {!categories.length && <div className={panelClass}>No service categories in the draft. Add a category to begin.</div>}
  </section>;
}

const BLOCK_TYPES: { type: BlockType; label: string }[] = [
  { type: "heading", label: "Heading" }, { type: "paragraph", label: "Paragraph" }, { type: "rich-text", label: "Rich text (plain text)" },
  { type: "image", label: "Image" }, { type: "gallery", label: "Image gallery" }, { type: "project-collection", label: "Project collection" },
  { type: "feature-grid", label: "Feature grid" }, { type: "technology-stack", label: "Technology stack" }, { type: "skills", label: "Skills list" },
  { type: "timeline", label: "Timeline" }, { type: "testimonials", label: "Testimonials" }, { type: "faq", label: "FAQ" },
  { type: "links", label: "Link collection" }, { type: "cta", label: "Call to action" }, { type: "video", label: "Video embed" },
  { type: "downloads", label: "Downloads" }, { type: "statistics", label: "Statistics" }, { type: "announcement", label: "Announcement" },
  { type: "divider", label: "Divider / spacing" }, { type: "two-column", label: "Two-column content" },
];

function BlockEditor({ block, assets, onChange, onDelete, onMoveUp, onMoveDown }: {
  block: ContentBlock; assets: MediaAsset[]; onChange: (block: ContentBlock) => void; onDelete: () => void; onMoveUp: () => void; onMoveDown: () => void;
}) {
  const updateItems = (index: number, patch: Partial<ContentItem>) => onChange({ ...block, items: (block.items ?? []).map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  const addItem = () => onChange({ ...block, items: [...(block.items ?? []), { id: newId("item"), label: "", text: "", href: "" }] });
  return <details className="rounded-lg border border-black/10 bg-white p-3" open><summary className="cursor-pointer text-sm font-semibold">{BLOCK_TYPES.find((entry) => entry.type === block.type)?.label ?? block.type}{block.heading ? ` · ${block.heading}` : ""}</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="Block type"><select value={block.type} onChange={(event) => onChange({ ...block, type: event.target.value as BlockType })} className={inputClass}>{BLOCK_TYPES.map((entry) => <option key={entry.type} value={entry.type}>{entry.label}</option>)}</select></Field><TextInput label="Heading / title" value={block.heading ?? ""} onChange={(heading) => onChange({ ...block, heading })} /><div className="sm:col-span-2"><TextArea label="Text / safe plain text" value={block.text ?? ""} onChange={(text) => onChange({ ...block, text })} rows={4} hint="HTML is not executed" /></div><TextInput label="Button / link label" value={block.label ?? ""} onChange={(label) => onChange({ ...block, label })} /><TextInput label="Link URL" type="url" value={block.href ?? ""} onChange={(href) => onChange({ ...block, href })} placeholder="https://…" />
      {block.type === "video" && <div className="sm:col-span-2"><TextInput label="Video embed URL" type="url" value={block.embedUrl ?? ""} onChange={(embedUrl) => onChange({ ...block, embedUrl })} placeholder="YouTube or Vimeo HTTPS embed URL" /></div>}
      {block.type === "project-collection" && <div className="sm:col-span-2"><TextArea label="Project IDs or slugs" value={(block.projectIds ?? []).join("\n")} onChange={(value) => onChange({ ...block, projectIds: readTextList(value) })} rows={3} hint="Leave blank to show featured published projects" /></div>}
      {(block.type === "image" || block.type === "gallery") && <div className="sm:col-span-2"><MediaField label="Image" value={block.image ?? ""} alt={block.alt ?? ""} assets={assets} onChange={(image) => onChange({ ...block, image })} onAltChange={(alt) => onChange({ ...block, alt })} /></div>}
      {block.type === "two-column" && <><TextArea label="Left column" value={block.left ?? ""} onChange={(left) => onChange({ ...block, left })} rows={3} /><TextArea label="Right column" value={block.right ?? ""} onChange={(right) => onChange({ ...block, right })} rows={3} /></>}
      <div className="sm:col-span-2"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">Items · links, FAQ, features, downloads, statistics</span><button type="button" onClick={addItem} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-black/15 px-3 text-xs font-semibold"><Plus size={13} /> Add item</button></div><div className="mt-2 space-y-2">{(block.items ?? []).map((item, index) => <div key={item.id} className="space-y-3 rounded-lg bg-black/[.025] p-2"><div className="grid gap-2 sm:grid-cols-[.8fr_1.2fr_1fr_40px]"><TextInput label="Label / question" value={item.label} onChange={(label) => updateItems(index, { label })} /><TextInput label="Value / answer" value={item.text ?? ""} onChange={(text) => updateItems(index, { text })} /><TextInput label="Optional URL" type="url" value={item.href ?? ""} onChange={(href) => updateItems(index, { href })} /><button onClick={() => onChange({ ...block, items: block.items?.filter((_, i) => i !== index) })} aria-label={`Remove item ${index + 1}`} className="mt-5 grid h-10 w-10 place-items-center rounded-lg border border-black/10 text-red-800"><Trash2 size={13} /></button></div><MediaField label="Optional item image" value={item.image ?? ""} alt={item.alt ?? ""} assets={assets} onChange={(image, asset) => updateItems(index, { image, ...(asset ? { alt: asset.alt_text } : {}) })} onAltChange={(alt) => updateItems(index, { alt })} hint="Used by card-style blocks" /></div>)}</div></div>
    </div><div className="mt-3 flex flex-wrap gap-2"><button onClick={onMoveUp} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-black/10 px-3 text-xs"><ArrowUp size={13} /> Move up</button><button onClick={onMoveDown} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-black/10 px-3 text-xs"><ArrowDown size={13} /> Move down</button><button onClick={onDelete} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-xs text-red-800"><Trash2 size={13} /> Remove block</button></div>
  </details>;
}

function PageForm({ page, assets, onChange, onDelete }: { page: ContentPage; assets: MediaAsset[]; onChange: (page: ContentPage) => void; onDelete: () => void }) {
  const patchBlock = (index: number, block: ContentBlock) => onChange({ ...page, blocks: page.blocks.map((entry, i) => i === index ? block : entry) });
  const moveBlock = (index: number, direction: -1 | 1) => {
    const blocks = [...page.blocks]; const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]]; onChange({ ...page, blocks });
  };
  return <div className="space-y-4"><section className={panelClass}><div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Page details</h2><p className="mt-1 text-xs text-black/50">New pages use a supported template and never execute custom HTML or JavaScript.</p></div><button onClick={onDelete} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-red-900/15 text-red-900" aria-label="Remove page from draft"><Trash2 size={15} /></button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><TextInput label="Page title" value={page.title} onChange={(title) => onChange({ ...page, title })} /><TextInput label="Slug" value={page.slug} onChange={(slug) => onChange({ ...page, slug: slugify(slug) })} hint="lowercase / hyphens" /><TextInput label="Short description" value={page.description} onChange={(description) => onChange({ ...page, description })} /><Field label="Visibility"><VisibilitySelect value={page.visibility} onChange={(visibility) => onChange({ ...page, visibility })} /></Field><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={page.navigation} onChange={(event) => onChange({ ...page, navigation: event.target.checked })} className="h-4 w-4 accent-black" /> Add to public navigation</label></div></section>
    <section className={panelClass}><div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Content blocks</h2><p className="mt-1 text-xs text-black/50">Plain text is escaped by React. Video links are validated against supported providers.</p></div><select aria-label="Add content block" value="" onChange={(event) => { const type = event.target.value as BlockType; if (type) onChange({ ...page, blocks: [...page.blocks, { id: newId("block"), type, heading: "", text: "" }] }); }} className="min-h-11 max-w-52 rounded-lg border border-black/15 bg-white px-2 text-xs"><option value="">Add block…</option>{BLOCK_TYPES.map((entry) => <option key={entry.type} value={entry.type}>{entry.label}</option>)}</select></div><div className="mt-4 space-y-2">{page.blocks.map((block, index) => <BlockEditor key={block.id} block={block} assets={assets} onChange={(next) => patchBlock(index, next)} onDelete={() => onChange({ ...page, blocks: page.blocks.filter((_, i) => i !== index) })} onMoveUp={() => moveBlock(index, -1)} onMoveDown={() => moveBlock(index, 1)} />)}{!page.blocks.length && <p className="rounded-lg bg-black/[.03] p-3 text-xs text-black/50">This page has no content blocks yet.</p>}</div></section>
  </div>;
}

export function PagesPanel({ document, setDocument, assets }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>>; assets: MediaAsset[] }) {
  const pages = [...document.pages].sort((a, b) => a.displayOrder - b.displayOrder);
  const [selectedId, setSelectedId] = useState<string | null>(pages[0]?.id ?? null);
  const selected = pages.find((page) => page.id === selectedId) ?? pages[0] ?? null;
  const addPage = () => { const id = newId("page"); const page: ContentPage = { id, title: "New page", slug: `new-page-${id.slice(-4)}`, description: "", visibility: "draft", displayOrder: document.pages.length, navigation: false, blocks: [] }; setDocument((current) => ({ ...current, pages: [...current.pages, page] })); setSelectedId(id); };
  const updatePage = (page: ContentPage) => setDocument((current) => ({ ...current, pages: current.pages.map((entry) => entry.id === page.id ? page : entry) }));
  const removePage = () => { if (!selected || !window.confirm(`Remove “${selected.title}” from the draft? Published content stays live until you publish.`)) return; setDocument((current) => ({ ...current, pages: current.pages.filter((entry) => entry.id !== selected.id) })); setSelectedId(pages.find((page) => page.id !== selected.id)?.id ?? null); };
  const movePage = (direction: -1 | 1) => {
    if (!selected) return;
    const ordered = [...pages];
    const index = ordered.findIndex((page) => page.id === selected.id);
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setDocument((current) => ({ ...current, pages: ordered.map((page, displayOrder) => ({ ...page, displayOrder })) }));
  };
  return <section className="space-y-4" aria-labelledby="pages-heading"><header className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Schema-driven content</p><h1 id="pages-heading" className="mt-1 text-2xl font-semibold tracking-tight">Pages &amp; Sections</h1><p className="mt-1 text-sm text-black/60">Compose supported blocks, reorder sections, and publish pages without arbitrary code.</p></div><button onClick={addPage} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white"><Plus size={15} /> Add page</button></header><div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)]"><aside className={`${panelClass} h-fit`} aria-label="Page list"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-black/50">{pages.length} pages</p><div className="flex gap-1"><button type="button" onClick={() => movePage(-1)} disabled={!selected || pages[0]?.id === selected.id} aria-label="Move page up" className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-black/10 disabled:opacity-40"><ArrowUp size={13} /></button><button type="button" onClick={() => movePage(1)} disabled={!selected || pages[pages.length - 1]?.id === selected.id} aria-label="Move page down" className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-black/10 disabled:opacity-40"><ArrowDown size={13} /></button></div></div><div className="mt-3 space-y-1.5">{pages.map((page) => <button key={page.id} onClick={() => setSelectedId(page.id)} aria-current={selected?.id === page.id ? "true" : undefined} className={`w-full rounded-lg border px-3 py-2.5 text-left ${selected?.id === page.id ? "border-black bg-black/[.04]" : "border-transparent hover:border-black/10"}`}><span className="block truncate text-sm font-semibold">{page.title}</span><span className="mt-1 block text-[10px] text-black/50">#/page/{page.slug} · {page.visibility}</span></button>)}</div></aside>{selected ? <PageForm key={selected.id} page={selected} assets={assets} onChange={updatePage} onDelete={removePage} /> : <div className={`${panelClass} grid min-h-48 place-items-center text-sm text-black/50`}>Add a page to start a new section.</div>}</div></section>;
}

export function ContactSeoPanel({ document, setDocument }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>> }) {
  const updateSite = (patch: Partial<PortfolioDocument["site"]>) => setDocument((current) => ({ ...current, site: { ...current.site, ...patch } }));
  const updateContact = (patch: Partial<PortfolioDocument["contact"]>) => setDocument((current) => ({ ...current, contact: { ...current.contact, ...patch } }));
  const updateSocial = (id: string, patch: Partial<PortfolioDocument["contact"]["socials"][number]>) => updateContact({ socials: document.contact.socials.map((social) => social.id === id ? { ...social, ...patch } : social) });
  const addSocial = () => updateContact({ socials: [...document.contact.socials, { id: newId("link"), label: "New link", handle: "", href: "", visibility: "draft" }] });
  return <section className="space-y-4" aria-labelledby="contact-heading"><header><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Site settings</p><h1 id="contact-heading" className="mt-1 text-2xl font-semibold tracking-tight">Contact &amp; SEO</h1><p className="mt-1 text-sm text-black/60">Edit contact destinations and public metadata. Changes remain drafts until published.</p></header>
    <section className={panelClass}><h2 className="text-base font-semibold">Contact details</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><TextInput label="Contact email" type="email" value={document.contact.email} onChange={(email) => updateContact({ email })} /><TextInput label="Resume / CV URL" type="url" value={document.contact.resume} onChange={(resume) => updateContact({ resume })} placeholder="Optional HTTPS URL" /><TextInput label="Availability message" value={document.contact.availability} onChange={(availability) => updateContact({ availability })} /><TextInput label="Reply-time note" value={document.contact.replyTime} onChange={(replyTime) => updateContact({ replyTime })} /><TextInput label="Booking label" value={document.contact.bookingLabel} onChange={(bookingLabel) => updateContact({ bookingLabel })} /><TextInput label="Booking URL" type="url" value={document.contact.bookingUrl} onChange={(bookingUrl) => updateContact({ bookingUrl })} placeholder="Optional HTTPS link" /><div className="sm:col-span-2"><TextArea label="Contact section description" value={document.contact.description} onChange={(description) => updateContact({ description })} rows={3} /></div></div></section>
    <section className={panelClass}><div className="flex items-center justify-between gap-2"><div><h2 className="text-base font-semibold">Social and custom links</h2><p className="mt-1 text-xs text-black/50">Use HTTPS or mailto links. Hidden links are excluded from the public content projection.</p></div><button onClick={addSocial} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-black/15 px-3 text-xs font-semibold"><Plus size={14} /> Add link</button></div><div className="mt-4 space-y-3">{document.contact.socials.map((social) => <div key={social.id} className="grid gap-3 rounded-lg border border-black/10 p-3 sm:grid-cols-2"><TextInput label="Label" value={social.label} onChange={(label) => updateSocial(social.id, { label })} /><TextInput label="Handle" value={social.handle ?? ""} onChange={(handle) => updateSocial(social.id, { handle })} /><TextInput label="URL" type="url" value={social.href ?? ""} onChange={(href) => updateSocial(social.id, { href })} /><Field label="Visibility"><VisibilitySelect value={social.visibility} onChange={(visibility) => updateSocial(social.id, { visibility })} /></Field><button onClick={() => updateContact({ socials: document.contact.socials.filter((item) => item.id !== social.id) })} className="inline-flex min-h-10 items-center gap-1.5 text-xs text-red-800"><Trash2 size={13} /> Remove link</button></div>)}</div></section>
    <section className={panelClass}><h2 className="text-base font-semibold">Search and sharing metadata</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><TextInput label="Brand name" value={document.site.brandName} onChange={(brandName) => updateSite({ brandName })} /><TextInput label="Site title" value={document.site.title} onChange={(title) => updateSite({ title })} /><TextInput label="Canonical URL" type="url" value={document.site.canonicalUrl} onChange={(canonicalUrl) => updateSite({ canonicalUrl })} placeholder="https://your-domain.example" /><TextInput label="Social sharing image URL" type="url" value={document.site.socialImage} onChange={(socialImage) => updateSite({ socialImage })} placeholder="Optional HTTPS image" /><div className="sm:col-span-2"><TextArea label="Default site description" value={document.site.description} onChange={(description) => updateSite({ description })} rows={3} /></div><TextInput label="Logo URL / media reference" value={document.site.logo} onChange={(logo) => updateSite({ logo })} /><TextInput label="Favicon URL / media reference" value={document.site.favicon} onChange={(favicon) => updateSite({ favicon })} /><div className="sm:col-span-2"><TextArea label="Footer content" value={document.site.footer} onChange={(footer) => updateSite({ footer })} rows={2} /></div></div><p className="mt-3 text-xs leading-5 text-black/50">This SPA sets client-side title/description metadata. Social crawlers may still require static generation or a server-rendered metadata route; the current Vite single-file hosting does not pre-render individual project pages.</p></section>
  </section>;
}

export function AppearancePanel({ document, setDocument }: { document: PortfolioDocument; setDocument: Dispatch<SetStateAction<PortfolioDocument>> }) {
  const appChoices = ["about", "work", "services", "contact", "terminal", "notes", "resume", "mail", "paint", "arcade", "estimator", "diagnostics", "playground"];
  const updateDesktop = (patch: Partial<PortfolioDocument["desktop"]>) => setDocument((current) => ({ ...current, desktop: { ...current.desktop, ...patch } }));
  return <section className="space-y-4" aria-labelledby="appearance-heading"><header><p className="font-mono text-[11px] uppercase tracking-[.15em] text-black/45">Presentation</p><h1 id="appearance-heading" className="mt-1 text-2xl font-semibold tracking-tight">Appearance</h1><p className="mt-1 text-sm text-black/60">Only supported presentation settings are exposed here; custom executable React apps still require reviewed code.</p></header>
    <section className={panelClass}><h2 className="text-base font-semibold">Public app visibility</h2><p className="mt-1 text-xs text-black/50">Controls which built-in apps appear in the Apps launcher, Dock, and command search. Existing direct links remain available; System Settings stays visible for local preferences.</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{appChoices.map((app) => <label key={app} className="flex min-h-11 items-center gap-2 rounded-lg border border-black/10 px-3 text-sm capitalize"><input type="checkbox" checked={document.desktop.visibleApps.includes(app)} onChange={(event) => updateDesktop({ visibleApps: event.target.checked ? [...new Set([...document.desktop.visibleApps, app])] : document.desktop.visibleApps.filter((entry) => entry !== app) })} className="h-4 w-4 accent-black" />{app}</label>)}</div></section>
    <section className={panelClass}><h2 className="text-base font-semibold">Primary dock order</h2><p className="mt-1 text-xs text-black/50">Reorder the supported primary items. Unknown IDs are ignored; social links and local System Settings keep their existing positions.</p><TextArea label="Primary item IDs, one per line" value={document.desktop.dockItems.join("\n")} onChange={(value) => updateDesktop({ dockItems: readTextList(value) })} rows={4} hint="about · work · services · apps" /></section>
    <section className={panelClass}><h2 className="text-base font-semibold">Wallpaper</h2><p className="mt-1 text-sm leading-6 text-black/60">The portfolio currently ships one built-in animated wallpaper. The owner CMS does not offer a wallpaper selector until additional local assets are available.</p><p className="mt-3 rounded-lg bg-black/[.03] px-3 py-2 font-mono text-xs text-black/60">Animated Desktop · {document.site.wallpaper || "animated-bg"}</p></section>
  </section>;
}

export function MfaPanel() {
  const [factors, setFactors] = useState<Array<{ id: string; friendly_name?: string; status?: string; factor_type?: string }>>([]);
  const [enrollment, setEnrollment] = useState<{ id: string; qrCode: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (!supabase) return;
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) setMessage("MFA factors could not be loaded.");
    else setFactors(data.totp ?? []);
  };
  useEffect(() => { void refresh(); }, []);
  const start = async () => {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Designwithrahma owner" });
    if (error) setMessage("Authenticator setup could not be started.");
    else setEnrollment({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    setBusy(false);
  };
  const verify = async () => {
    if (!supabase || !enrollment || !/^\d{6}$/.test(code)) { setMessage("Enter the six-digit code from your authenticator app."); return; }
    setBusy(true);
    const challenge = await supabase.auth.mfa.challenge({ factorId: enrollment.id });
    const result = challenge.error ? challenge : await supabase.auth.mfa.verify({ factorId: enrollment.id, challengeId: challenge.data.id, code });
    if (result.error) setMessage("That code could not be verified. Try the current code shown in your authenticator.");
    else { setEnrollment(null); setCode(""); setMessage("Multi-factor authentication is enabled for this account."); await refresh(); }
    setBusy(false);
  };
  const remove = async (id: string) => {
    if (!window.confirm("Remove this authenticator factor? This reduces account security.")) return;
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    setMessage(error ? "The authenticator factor could not be removed." : "Authenticator factor removed.");
    await refresh(); setBusy(false);
  };
  return <section className={panelClass}><h2 className="text-base font-semibold">Multi-factor authentication</h2><p className="mt-1 text-xs leading-5 text-black/55">Supabase Auth provides TOTP MFA. Add an authenticator app to the owner account; recovery settings remain managed by the provider.</p>{message && <p role="status" className="mt-3 rounded-lg bg-black/[.04] p-3 text-xs">{message}</p>}{enrollment ? <div className="mt-4 space-y-3"><img src={enrollment.qrCode} alt="Scan this QR code with your authenticator app" className="h-44 w-44 rounded-lg border border-black/10 bg-white p-2" /><p className="text-xs">Manual setup key: <code className="select-all break-all rounded bg-black/[.05] p-1">{enrollment.secret}</code></p><TextInput label="Authenticator code" value={code} onChange={setCode} placeholder="123456" maxLength={6} /><button disabled={busy} onClick={() => void verify()} className="min-h-11 rounded-lg bg-[#202023] px-4 text-sm font-semibold text-white">Verify and enable</button></div> : <div className="mt-4 space-y-2">{factors.map((factor) => <div key={factor.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-black/10 p-3"><span className="text-sm">{factor.friendly_name || "Authenticator app"} · {factor.status}</span><button disabled={busy} onClick={() => void remove(factor.id)} className="min-h-10 px-2 text-xs text-red-800 underline">Remove</button></div>)}{!factors.length && <button disabled={busy} onClick={() => void start()} className="min-h-11 rounded-lg border border-black/15 px-4 text-sm font-semibold">Add authenticator app</button>}</div>}</section>;
}
