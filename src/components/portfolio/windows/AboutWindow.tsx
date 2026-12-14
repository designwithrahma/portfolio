import { ArrowUpRight } from "lucide-react";
import { usePortfolioContent } from "@/cms/PortfolioProvider";

interface Props {
  onOpenContact: () => void;
}

function Fact({ k, v }: { k: string; v: string }) {
  if (!v) return null;
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-ink/[0.08] pb-2">
      <span className="font-mono text-[12px] text-ink/60">{k}</span>
      <span className="text-right text-[12px] font-medium text-ink/75">{v}</span>
    </div>
  );
}

export function AboutWindow({ onOpenContact }: Props) {
  const { document, includeUnpublished } = usePortfolioContent();
  const { about, contact } = document;
  const experiences = about.experience.filter((entry) => includeUnpublished || entry.visibility === "published");
  const education = about.education.filter((entry) => includeUnpublished || entry.visibility === "published");
  const capabilities = [
    { label: "Design", items: about.skills.design },
    { label: "Development", items: about.skills.development },
  ];

  return (
    <div className="os-scroll h-full overflow-y-auto overscroll-contain">
      <div className="grid gap-9 px-5 pb-12 pt-6 md:grid-cols-[280px_1fr] md:gap-10 md:px-9 md:pt-8">
        <div>
          <figure>
            <div className="overflow-hidden rounded-[12px] bg-[#d9d9d4] ring-1 ring-black/10">
              <img
                src={about.profilePhoto || "/assets/portfolio-bg-poster.webp"}
                alt={about.profilePhotoAlt || "Portfolio profile image"}
                className="aspect-[4/3] w-full object-cover"
                style={{ objectPosition: `${about.profileFocalX * 100}% ${about.profileFocalY * 100}%` }}
              />
            </div>
            <figcaption className="mt-3 text-[12px] text-ink/60">{about.displayName} · {document.site.brandName}</figcaption>
          </figure>

          <div className="mt-5 space-y-2">
            <Fact k="Based in" v={about.location} />
            <Fact k="Timezone" v={about.timezone} />
            <Fact k="Discipline" v={about.discipline} />
            <Fact k="Status" v={contact.availability} />
          </div>
        </div>

        <div>
          <p className="text-[12px] font-medium text-ink/60">About</p>
          <h2 className="mt-3 max-w-[24ch] text-[clamp(25px,3.4vw,34px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">{about.headline}</h2>
          <p className="mt-5 max-w-[60ch] whitespace-pre-line text-[14.5px] leading-[1.78] text-ink/72">{about.biography || about.introduction}</p>

          <div className="mt-9 grid gap-7 sm:grid-cols-2">
            {capabilities.map((capability) => (
              <div key={capability.label}>
                <p className="font-mono text-[12px] text-ink/60">{capability.label}</p>
                <ul className="mt-3 space-y-2">
                  {capability.items.slice(0, 8).map((item, index) => (
                    <li key={item} className="flex items-baseline gap-2 text-[13px] leading-snug text-ink/75">
                      <span className="font-mono text-[9px] text-ink/30">{String(index + 1).padStart(2, "0")}</span>{item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {experiences.length > 0 && <div className="mt-9">
            <p className="font-mono text-[12px] text-ink/60">Experience</p>
            <div className="mt-3">
              {experiences.map((entry) => (
                <article key={entry.id} className="border-b border-ink/[0.08] py-3 first:border-t">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[13.5px] font-medium text-ink/80">{entry.title}{entry.organization ? ` · ${entry.organization}` : ""}</p>
                    <p className="shrink-0 font-mono text-[10.5px] text-ink/45">{entry.period}</p>
                  </div>
                  {entry.description && <p className="mt-2 whitespace-pre-line text-[12px] leading-[1.65] text-ink/60">{entry.description}</p>}
                </article>
              ))}
            </div>
          </div>}

          {education.length > 0 && <div className="mt-9">
            <p className="font-mono text-[12px] text-ink/60">Education</p>
            <div className="mt-3">
              {education.map((entry) => (
                <article key={entry.id} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/[0.08] py-3 first:border-t">
                  <p className="text-[13px] font-medium text-ink/80">{entry.title}{entry.organization ? ` · ${entry.organization}` : ""}</p>
                  <p className="shrink-0 font-mono text-[10.5px] text-ink/45">{entry.period}</p>
                </article>
              ))}
            </div>
          </div>}

          {about.skills.tools.length > 0 && <div className="mt-9">
            <p className="font-mono text-[12px] text-ink/60">Daily tools</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {about.skills.tools.map((tool) => <span key={tool} className="rounded-full border border-ink/12 px-2.5 py-1 font-mono text-[10px] tracking-[0.04em] text-ink/60">{tool}</span>)}
            </div>
          </div>}

          <div className="mt-10 flex flex-wrap items-center gap-4">
            <button type="button" onClick={onOpenContact} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] bg-ink px-4 text-[13px] font-medium text-paper transition-colors hover:bg-black active:translate-y-px">Start a project <ArrowUpRight size={14} /></button>
            {contact.email && <a href={`mailto:${contact.email}`} className="min-h-11 content-center text-[13px] font-medium text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink">{contact.email}</a>}
            {contact.resume && <a href={contact.resume} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-ink/60 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink">View résumé <ArrowUpRight size={13} /></a>}
          </div>
        </div>
      </div>
    </div>
  );
}
