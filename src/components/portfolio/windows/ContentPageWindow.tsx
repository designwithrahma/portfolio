import { ArrowUpRight, Layers3 } from "lucide-react";
import type { ContentBlock, ContentItem, ContentPage } from "@/cms/schema";
import type { Project } from "@/data/projects";
import { usePortfolioContent } from "@/cms/PortfolioProvider";

function safeLink(value: string | undefined) {
  const candidate = value?.trim();
  if (!candidate) return undefined;
  if (candidate.startsWith("/") && !candidate.startsWith("//")) return candidate;
  if (candidate.startsWith("#")) return candidate;
  try {
    const url = new URL(candidate, window.location.origin);
    return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function safeImage(value: string | undefined) {
  const candidate = value?.trim();
  if (!candidate) return undefined;
  if (candidate.startsWith("/") && !candidate.startsWith("//")) return candidate;
  try {
    const url = new URL(candidate, window.location.origin);
    return url.protocol === "https:" || url.origin === window.location.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function safeEmbed(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const allowed = url.protocol === "https:" && (
      (url.hostname === "www.youtube-nocookie.com" && url.pathname.startsWith("/embed/")) ||
      (url.hostname === "www.youtube.com" && url.pathname.startsWith("/embed/")) ||
      (url.hostname === "player.vimeo.com" && url.pathname.startsWith("/video/"))
    );
    return allowed ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function ExternalLink({ href, children }: { href?: string; children: string }) {
  const safe = safeLink(href);
  if (!safe) return null;
  const external = /^https?:/i.test(safe);
  return (
    <a
      href={safe}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-medium text-paper transition-colors hover:bg-black"
    >
      {children}<ArrowUpRight size={13} />
    </a>
  );
}

function ItemGrid({ items, variant = "plain" }: { items: ContentItem[]; variant?: "plain" | "faq" | "links" }) {
  if (!items.length) return null;
  if (variant === "faq") {
    return (
      <div className="divide-y divide-ink/10 border-y border-ink/10">
        {items.map((item) => (
          <details key={item.id} className="py-3">
            <summary className="cursor-pointer text-sm font-medium text-ink marker:text-ink/40">{item.label}</summary>
            {item.text && <p className="mt-2 max-w-[68ch] whitespace-pre-line text-sm leading-6 text-ink/65">{item.text}</p>}
          </details>
        ))}
      </div>
    );
  }
  return (
    <ul className={variant === "links" ? "flex flex-wrap gap-2" : "grid gap-3 sm:grid-cols-2"}>
      {items.map((item) => {
        const image = safeImage(item.image);
        const safe = safeLink(item.href);
        return (
          <li key={item.id} className={variant === "links" ? "" : "rounded-xl border border-ink/10 bg-white/70 p-4"}>
            {variant === "links" ? (
              safe ? <ExternalLink href={safe}>{item.label}</ExternalLink> : <span className="text-sm text-ink/65">{item.label}</span>
            ) : (
              <>
                {image && <img src={image} alt={item.alt ?? ""} loading="lazy" decoding="async" className="mb-3 aspect-[16/10] w-full rounded-lg object-cover" />}
                <h3 className="text-sm font-medium text-ink">{item.label}</h3>
                {item.text && <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-ink/65">{item.text}</p>}
                {safe && <a href={safe} target={/^https?:/i.test(safe) ? "_blank" : undefined} rel={/^https?:/i.test(safe) ? "noopener noreferrer" : undefined} className="mt-3 inline-flex min-h-9 items-center gap-1 text-xs font-medium underline underline-offset-4">Learn more <ArrowUpRight size={12} /></a>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ProjectCollection({ block, projects, onOpenProject }: {
  block: ContentBlock;
  projects: Project[];
  onOpenProject: (id: string) => void;
}) {
  const selected = block.projectIds?.length
    ? projects.filter((project) => block.projectIds?.includes(project.id) || block.projectIds?.includes(project.slug ?? ""))
    : projects.filter((project) => project.featured);
  if (!selected.length) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {selected.map((project) => (
        <button
          key={project.id}
          type="button"
          onClick={() => onOpenProject(project.id)}
          className="group overflow-hidden rounded-xl border border-ink/10 bg-white/75 text-left transition-colors hover:border-ink/25 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/50"
        >
          <img src={project.cover} alt={project.coverAlt || `${project.title} project cover`} loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover" />
          <span className="block p-4">
            <span className="block text-sm font-medium text-ink">{project.title}</span>
            {project.summary && <span className="mt-1 block text-xs leading-5 text-ink/60">{project.summary}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function ContentBlockView({ block, projects, onOpenProject }: {
  block: ContentBlock;
  projects: Project[];
  onOpenProject: (id: string) => void;
}) {
  if (block.type === "divider") return <hr className="border-ink/10" />;
  if (block.type === "project-collection") return <ProjectCollection block={block} projects={projects} onOpenProject={onOpenProject} />;

  if (block.type === "image") {
    const image = safeImage(block.image);
    return image ? <figure className="overflow-hidden rounded-xl border border-ink/10 bg-white"><img src={image} alt={block.alt ?? ""} loading="lazy" decoding="async" className="max-h-[70vh] w-full object-contain" />{block.text && <figcaption className="px-3 py-2 text-xs text-ink/55">{block.text}</figcaption>}</figure> : null;
  }

  if (block.type === "gallery") {
    const images = [
      ...(block.image ? [{ id: block.id, label: block.heading ?? "", text: block.text, image: block.image, alt: block.alt }] : []),
      ...(block.items ?? []).filter((item) => item.image),
    ];
    if (!images.length) return null;
    return <div className="grid gap-3 sm:grid-cols-2">{images.map((image) => {
      const src = safeImage(image.image);
      return src ? <figure key={image.id} className="overflow-hidden rounded-xl border border-ink/10 bg-white"><img src={src} alt={image.alt ?? ""} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />{(image.label || image.text) && <figcaption className="p-3 text-xs text-ink/55">{image.label || image.text}</figcaption>}</figure> : null;
    })}</div>;
  }

  if (block.type === "video") {
    const embed = safeEmbed(block.embedUrl);
    return embed ? <div className="overflow-hidden rounded-xl border border-ink/10 bg-black"><iframe src={embed} title={block.heading || "Embedded video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen className="aspect-video w-full" /></div> : null;
  }

  if (block.type === "heading") return null;
  if (block.type === "faq") return <ItemGrid items={block.items ?? []} variant="faq" />;
  if (block.type === "links") return <ItemGrid items={block.items ?? []} variant="links" />;
  if (block.type === "downloads" && block.items?.length) return <ItemGrid items={block.items} variant="links" />;
  if (["feature-grid", "technology-stack", "skills", "timeline", "testimonials", "statistics"].includes(block.type)) {
    return <ItemGrid items={block.items ?? []} />;
  }

  if (block.type === "two-column") {
    return <div className="grid gap-4 md:grid-cols-2"><p className="whitespace-pre-line text-sm leading-7 text-ink/70">{block.left}</p><p className="whitespace-pre-line text-sm leading-7 text-ink/70">{block.right}</p></div>;
  }

  if (block.type === "announcement") {
    return <aside className="rounded-xl border border-emerald-800/15 bg-emerald-50/70 p-4 text-sm leading-6 text-emerald-950">{block.text}</aside>;
  }

  return (
    <div>
      {block.text && <p className="max-w-[72ch] whitespace-pre-line text-sm leading-7 text-ink/70">{block.text}</p>}
      {(block.type === "cta" || block.type === "downloads") && block.href && (
        <div className="mt-4"><ExternalLink href={block.href}>{block.label || "Open link"}</ExternalLink></div>
      )}
    </div>
  );
}

export function ContentPageWindow({ page, onOpenProject }: { page: ContentPage; onOpenProject: (id: string) => void }) {
  const { projects: contentProjects } = usePortfolioContent();
  const projects = contentProjects as Project[];
  const blocks = page.blocks;

  return (
    <div className="os-scroll h-full overflow-y-auto overscroll-contain bg-[#f8f7f4] text-ink">
      <header className="border-b border-ink/10 bg-white/65 px-5 py-6 sm:px-8 sm:py-8">
        <p className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[.18em] text-ink/40"><Layers3 size={12} /> Public page · #/page/{page.slug}</p>
        <h1 className="mt-2 text-[clamp(27px,4vw,42px)] font-medium leading-tight tracking-[-.035em]">{page.title}</h1>
        {page.description && <p className="mt-3 max-w-[62ch] text-sm leading-6 text-ink/60">{page.description}</p>}
      </header>
      <div className="mx-auto max-w-4xl space-y-8 px-5 py-6 sm:space-y-10 sm:px-8 sm:py-9">
        {blocks.map((block) => (
          <section key={block.id} aria-label={block.heading || undefined} className="space-y-3">
            {block.heading && block.type !== "heading" && <h2 className="text-lg font-medium tracking-tight text-ink">{block.heading}</h2>}
            {block.type === "heading" && block.heading && <h2 className="text-xl font-medium tracking-tight text-ink">{block.heading}</h2>}
            {block.type === "heading" && block.text && <p className="whitespace-pre-line text-sm leading-7 text-ink/65">{block.text}</p>}
            <ContentBlockView block={block} projects={projects} onOpenProject={onOpenProject} />
          </section>
        ))}
        {!blocks.length && <p className="rounded-xl border border-dashed border-ink/15 bg-white/50 p-5 text-sm text-ink/55">This page has no published content yet.</p>}
      </div>
    </div>
  );
}
