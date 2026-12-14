import { useState } from "react";
import { Download, FileText, Briefcase, GraduationCap, Code2, Sparkles, Printer } from "lucide-react";
import { usePortfolioContent } from "@/cms/PortfolioProvider";

function safeResumeUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function ResumeWindow() {
  const [activeTab, setActiveTab] = useState<"experience" | "skills" | "education">("experience");
  const { document, includeUnpublished } = usePortfolioContent();
  const { about, contact } = document;
  const resumeUrl = safeResumeUrl(contact.resume);
  const experiences = includeUnpublished
    ? about.experience
    : about.experience.filter((entry) => entry.visibility === "published");
  const education = includeUnpublished
    ? about.education
    : about.education.filter((entry) => entry.visibility === "published");

  const handlePrint = () => window.print();

  return (
    <div className="os-scroll h-full overflow-y-auto bg-white p-5 text-ink sm:p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex flex-col justify-between gap-4 border-b border-ink/10 pb-6 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-ink/40">
              <FileText size={13} className="text-emerald-700" />
              <span>Curriculum Vitae</span>
            </div>
            <h1 className="mt-1 text-2xl font-medium tracking-tight text-ink sm:text-3xl">
              {about.displayName}
            </h1>
            <p className="mt-0.5 text-sm font-mono text-ink/60">
              {[about.discipline, about.location].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              aria-label="Print resume"
              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-ink/5"
            >
              <Printer size={13} />
              <span className="hidden sm:inline">Print</span>
            </button>
            {resumeUrl && (
              <a
                href={resumeUrl}
                download
                className="flex min-h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-black"
              >
                <Download size={13} />
                <span>Download PDF</span>
              </a>
            )}
          </div>
        </header>

        {about.biography && (
          <div className="rounded-xl border border-ink/8 bg-ink/[0.03] p-4">
            <h2 className="mb-1.5 text-xs font-mono uppercase tracking-wider text-ink/40">Profile</h2>
            <p className="text-sm leading-relaxed text-ink/80">{about.biography}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-x-4 gap-y-2 border-b border-ink/10 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("experience")}
            aria-pressed={activeTab === "experience"}
            className={`flex cursor-pointer items-center gap-2 border-b-2 pb-2.5 transition-colors ${activeTab === "experience" ? "border-ink font-semibold text-ink" : "border-transparent text-ink/50 hover:text-ink"}`}
          >
            <Briefcase size={14} />
            <span>Experience ({experiences.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("skills")}
            aria-pressed={activeTab === "skills"}
            className={`flex cursor-pointer items-center gap-2 border-b-2 pb-2.5 transition-colors ${activeTab === "skills" ? "border-ink font-semibold text-ink" : "border-transparent text-ink/50 hover:text-ink"}`}
          >
            <Code2 size={14} />
            <span>Skills &amp; Tech</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("education")}
            aria-pressed={activeTab === "education"}
            className={`flex cursor-pointer items-center gap-2 border-b-2 pb-2.5 transition-colors ${activeTab === "education" ? "border-ink font-semibold text-ink" : "border-transparent text-ink/50 hover:text-ink"}`}
          >
            <GraduationCap size={14} />
            <span>Education ({education.length})</span>
          </button>
        </div>

        {activeTab === "experience" && (
          <div className="space-y-6">
            {experiences.length ? experiences.map((entry) => {
              const details = entry.description.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
              return (
                <article key={entry.id} className="relative space-y-2 border-l-2 border-ink/10 pl-6">
                  <div className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-ink" />
                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
                    <h3 className="text-base font-semibold text-ink">{entry.title}</h3>
                    <span className="text-xs font-mono text-ink/50">{entry.period}</span>
                  </div>
                  <div className="text-xs font-medium text-emerald-800">
                    {[entry.organization, entry.location].filter(Boolean).join(" · ")}
                  </div>
                  {details.length > 1 ? (
                    <ul className="ml-4 list-outside list-disc space-y-1 pt-1 text-xs leading-relaxed text-ink/70">
                      {details.map((detail, index) => <li key={`${entry.id}-detail-${index}`}>{detail}</li>)}
                    </ul>
                  ) : details[0] ? (
                    <p className="pt-1 text-xs leading-relaxed text-ink/70">{details[0]}</p>
                  ) : null}
                </article>
              );
            }) : (
              <p className="rounded-xl border border-dashed border-ink/15 p-5 text-sm text-ink/55">
                No experience entries are currently published.
              </p>
            )}
          </div>
        )}

        {activeTab === "skills" && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {([
              { title: "Design Craft", items: about.skills.design, icon: <Sparkles size={13} className="text-amber-600" /> },
              { title: "Development", items: about.skills.development, icon: <Code2 size={13} className="text-blue-600" /> },
              { title: "Tools & Stack", items: about.skills.tools, icon: <FileText size={13} className="text-purple-600" /> },
            ] as const).map((group) => (
              <section key={group.title} className="space-y-3 rounded-xl border border-ink/10 bg-ink/[0.02] p-4">
                <h2 className="flex items-center gap-1.5 text-xs font-mono font-semibold uppercase text-ink">
                  {group.icon}
                  <span>{group.title}</span>
                </h2>
                {group.items.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {group.items.map((skill) => (
                      <li key={skill} className="rounded-md border border-ink/10 bg-white px-2.5 py-1 text-xs text-ink/80">
                        {skill}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-xs text-ink/45">No items published.</p>}
              </section>
            ))}
          </div>
        )}

        {activeTab === "education" && (
          <div className="space-y-4">
            {education.length ? education.map((entry) => (
              <article key={entry.id} className="space-y-1 rounded-xl border border-ink/10 bg-white p-4">
                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
                  <h3 className="text-sm font-semibold text-ink">{entry.title}</h3>
                  <span className="text-xs font-mono text-ink/50">{entry.period}</span>
                </div>
                <p className="text-xs text-ink/60">{entry.organization}</p>
              </article>
            )) : (
              <p className="rounded-xl border border-dashed border-ink/15 p-5 text-sm text-ink/55">
                No education entries are currently published.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
