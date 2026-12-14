import { PORTFOLIO_CONFIG } from "@/config/portfolio";
import { PROJECT_CONFIG } from "@/config/projects";
import { SERVICE_CATEGORIES } from "@/config/services";

export const CONTENT_SCHEMA_VERSION = 1 as const;

export type Visibility = "published" | "draft" | "review" | "archived";
export type BlockType =
  | "heading"
  | "paragraph"
  | "rich-text"
  | "image"
  | "gallery"
  | "project-collection"
  | "feature-grid"
  | "technology-stack"
  | "skills"
  | "timeline"
  | "testimonials"
  | "faq"
  | "links"
  | "cta"
  | "video"
  | "downloads"
  | "statistics"
  | "announcement"
  | "divider"
  | "two-column";

export interface ContentItem {
  id: string;
  label: string;
  text?: string;
  href?: string;
  image?: string;
  alt?: string;
}

/** Content blocks contain plain text and typed data only; arbitrary HTML is never executed. */
export interface ContentBlock {
  id: string;
  type: BlockType;
  heading?: string;
  text?: string;
  image?: string;
  alt?: string;
  href?: string;
  label?: string;
  embedUrl?: string;
  projectIds?: string[];
  items?: ContentItem[];
  left?: string;
  right?: string;
}

export interface ProjectMedia {
  src: string;
  alt: string;
  caption?: string;
  focalX?: number;
  focalY?: number;
}

export interface ProjectContent {
  id: string;
  title: string;
  shortTitle: string;
  slug: string;
  summary: string;
  description: string;
  category: string;
  kind: "product" | "experiment";
  platform: string;
  technologies: string[];
  services: string[];
  role: string;
  year: string;
  developmentStatus: string;
  releaseStatus: string;
  featured: boolean;
  displayOrder: number;
  visibility: Visibility;
  icon: string;
  cover: string;
  coverAlt: string;
  coverFocalX: number;
  coverFocalY: number;
  gallery: ProjectMedia[];
  mobileScreens: ProjectMedia[];
  links: {
    live: string;
    repository: string;
    android: string;
    documentation: string;
    caseStudy: string;
    custom: ContentItem[];
  };
  details: {
    problem: string;
    solution: string;
    features: string[];
    technicalApproach: string;
    challenges: string;
    outcome: string;
    ownerNotes: string;
    verificationNotes: string;
  };
}

export interface AboutEntry {
  id: string;
  period: string;
  title: string;
  organization: string;
  location: string;
  description: string;
  visibility: Visibility;
  verificationNote: string;
}

export interface ServiceContent {
  id: string;
  title: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  categoryTitle: string;
  categoryTagline: string;
  categoryIcon: string;
  icon: string;
  deliverables: string[];
  pricingNote: string;
  action: "contact" | "estimate" | "showcase";
  actionLabel: string;
  featured: boolean;
  displayOrder: number;
  visibility: Visibility;
}

export interface ServiceCategoryContent {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  displayOrder: number;
  visibility: Visibility;
  services: ServiceContent[];
}

export interface ContentPage {
  id: string;
  title: string;
  slug: string;
  description: string;
  visibility: Visibility;
  displayOrder: number;
  navigation: boolean;
  blocks: ContentBlock[];
}

export interface PortfolioDocument {
  schemaVersion: typeof CONTENT_SCHEMA_VERSION;
  site: {
    brandName: string;
    title: string;
    description: string;
    canonicalUrl: string;
    logo: string;
    favicon: string;
    socialImage: string;
    footer: string;
    theme: "system" | "dark" | "light";
    wallpaper: string;
  };
  about: {
    displayName: string;
    location: string;
    timezone: string;
    discipline: string;
    headline: string;
    introduction: string;
    biography: string;
    profilePhoto: string;
    profilePhotoAlt: string;
    profileFocalX: number;
    profileFocalY: number;
    skills: { design: string[]; development: string[]; tools: string[] };
    experience: AboutEntry[];
    education: AboutEntry[];
    achievements: ContentItem[];
    supportingBlocks: ContentBlock[];
  };
  projects: ProjectContent[];
  services: ServiceCategoryContent[];
  pages: ContentPage[];
  contact: {
    email: string;
    description: string;
    availability: string;
    replyTime: string;
    resume: string;
    bookingLabel: string;
    bookingUrl: string;
    socials: Array<ContentItem & { handle?: string; visibility: Visibility }>;
  };
  desktop: {
    visibleApps: string[];
    shortcuts: ContentItem[];
    dockItems: string[];
    featuredProjectIds: string[];
  };
}

const emptyLinks = (): ProjectContent["links"] => ({
  live: "",
  repository: "",
  android: "",
  documentation: "",
  caseStudy: "",
  custom: [],
});

/** Maps the currently published source config into an editable draft document. */
export function createInitialDraft(): PortfolioDocument {
  const projects: ProjectContent[] = PROJECT_CONFIG.map((project, index) => ({
    id: project.id,
    title: project.title,
    shortTitle: project.title,
    slug: project.id,
    summary: project.summary ?? "",
    description: project.overview ?? "",
    category: project.category,
    kind: project.kind,
    platform: "",
    technologies: [...(project.stack ?? [])],
    services: [...(project.services ?? [])],
    role: project.role ?? "",
    year: project.year,
    developmentStatus: "",
    releaseStatus: "",
    featured: false,
    displayOrder: index,
    visibility: project.published === false ? "draft" : "published",
    icon: project.icon,
    cover: project.cover,
    coverAlt: `${project.title} project cover`,
    coverFocalX: 0.5,
    coverFocalY: 0.5,
    gallery: (project.gallery ?? []).map((image, imageIndex) => ({
      src: image.src,
      alt: image.caption || `${project.title} gallery image ${imageIndex + 1}`,
      caption: image.caption ?? "",
    })),
    mobileScreens: (project.mobileScreens ?? []).map((image, imageIndex) => ({
      src: image.src,
      alt: image.caption || `${project.title} mobile screenshot ${imageIndex + 1}`,
      caption: image.caption ?? "",
    })),
    links: {
      ...emptyLinks(),
      live: project.live ?? "",
      repository: project.repo ?? "",
    },
    details: {
      problem: project.challenge ?? "",
      solution: project.solution ?? "",
      features: [...(project.responsibilities ?? [])],
      technicalApproach: project.process ?? "",
      challenges: "",
      outcome: project.outcome ?? "",
      ownerNotes: "",
      verificationNotes: "",
    },
  }));

  const services = SERVICE_CATEGORIES.map((category, categoryIndex) => ({
    id: category.id,
    title: category.title,
    tagline: category.tagline,
    icon: category.icon,
    displayOrder: categoryIndex,
    visibility: "published" as const,
    services: category.services.map((service, serviceIndex) => ({
      id: service.id,
      title: service.title,
      shortDescription: service.description,
      description: service.description,
      categoryId: category.id,
      categoryTitle: category.title,
      categoryTagline: category.tagline,
      categoryIcon: category.icon,
      icon: category.icon,
      deliverables: [...(service.deliverables ?? [])],
      pricingNote: service.turnaround ?? "",
      action: service.action ?? "contact",
      actionLabel: service.actionLabel ?? "Request this",
      featured: service.featured ?? false,
      displayOrder: serviceIndex,
      visibility: "published" as const,
    })),
  }));

  const existingExperience: AboutEntry[] = PORTFOLIO_CONFIG.resume.experiences.map((entry, index) => ({
    id: `experience-${index + 1}`,
    period: entry.period,
    title: entry.role,
    organization: entry.company,
    location: entry.location,
    description: entry.highlights.join("\n"),
    // Existing owner statements are kept in the initial owner draft for review,
    // but are not promoted to a new published snapshot by default.
    visibility: "review",
    verificationNote: "Please confirm this entry and its publication permission before publishing.",
  }));
  const existingEducation: AboutEntry[] = PORTFOLIO_CONFIG.resume.education.map((entry, index) => ({
    id: `education-${index + 1}`,
    period: entry.year,
    title: entry.degree,
    organization: entry.institution,
    location: "",
    description: "",
    visibility: "review",
    verificationNote: "Please confirm this education entry before publishing.",
  }));

  return {
    schemaVersion: CONTENT_SCHEMA_VERSION,
    site: {
      brandName: PORTFOLIO_CONFIG.identity.name,
      title: PORTFOLIO_CONFIG.seo.title,
      description: PORTFOLIO_CONFIG.seo.description,
      canonicalUrl: PORTFOLIO_CONFIG.links.website,
      logo: "",
      favicon: "",
      socialImage: "",
      footer: "",
      theme: "system",
      wallpaper: "animated-bg",
    },
    about: {
      displayName: "Mohammed Rahmathullah",
      location: PORTFOLIO_CONFIG.identity.location,
      timezone: PORTFOLIO_CONFIG.identity.timezone,
      discipline: PORTFOLIO_CONFIG.identity.discipline,
      headline: "Design and development, from first idea to finished work.",
      introduction: PORTFOLIO_CONFIG.identity.bio,
      biography: PORTFOLIO_CONFIG.identity.bio,
      profilePhoto: "/assets/portfolio-bg-poster.webp",
      profilePhotoAlt: "Illustrated Designwithrahma desktop artwork",
      profileFocalX: 0.5,
      profileFocalY: 0.5,
      skills: {
        design: [...PORTFOLIO_CONFIG.resume.skills.design],
        development: [...PORTFOLIO_CONFIG.resume.skills.development],
        tools: [...PORTFOLIO_CONFIG.resume.skills.tools],
      },
      experience: existingExperience,
      education: existingEducation,
      achievements: [],
      supportingBlocks: [],
    },
    projects,
    services,
    pages: [],
    contact: {
      email: PORTFOLIO_CONFIG.contact.email,
      description: "Available for freelance work and collaborations.",
      availability: PORTFOLIO_CONFIG.identity.availability,
      replyTime: PORTFOLIO_CONFIG.contact.replyTime,
      resume: PORTFOLIO_CONFIG.links.resume,
      bookingLabel: PORTFOLIO_CONFIG.identity.bookingLabel,
      bookingUrl: PORTFOLIO_CONFIG.links.booking,
      socials: PORTFOLIO_CONFIG.socials.map((social) => ({
        id: social.id,
        label: social.label,
        handle: social.handle,
        href: social.href,
        visibility: "published",
      })),
    },
    desktop: {
      visibleApps: ["about", "work", "services", "contact", "terminal", "notes", "resume", "mail", "paint", "arcade", "estimator", "diagnostics", "playground"],
      shortcuts: [],
      dockItems: ["about", "work", "services", "apps"],
      featuredProjectIds: [],
    },
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const safeString = (value: unknown): string => (typeof value === "string" ? value : "");
const safeArray = <T>(value: unknown): T[] => (Array.isArray(value) ? value as T[] : []);

/** Reject malformed documents instead of silently rendering partial or unsafe content. */
export function validateDocument(value: unknown): { ok: true; document: PortfolioDocument } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(value)) return { ok: false, errors: ["Content must be a JSON object."] };
  if (value.schemaVersion !== CONTENT_SCHEMA_VERSION) errors.push("This content schema version is not supported.");
  if (!isRecord(value.site) || !isRecord(value.about) || !isRecord(value.contact)) errors.push("Required site, About, or contact data is missing.");
  if (!Array.isArray(value.projects) || !Array.isArray(value.services) || !Array.isArray(value.pages)) errors.push("Projects, services, and pages must be lists.");

  const projects = safeArray<ProjectContent>(value.projects);
  const slugs = new Set<string>();
  for (const [index, project] of projects.entries()) {
    if (!isRecord(project)) { errors.push(`Project ${index + 1} is invalid.`); continue; }
    if (!safeString(project.title).trim()) errors.push(`Project ${index + 1} needs a title.`);
    const slug = safeString(project.slug).trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.push(`Project ${index + 1} needs a lowercase URL slug.`);
    if (slugs.has(slug)) errors.push(`The project slug “${slug}” is used more than once.`);
    slugs.add(slug);
    if (!safeString(project.id).trim()) errors.push(`Project ${index + 1} needs a stable ID.`);
  }

  const pageSlugs = new Set<string>();
  for (const [index, page] of safeArray<ContentPage>(value.pages).entries()) {
    if (!isRecord(page)) { errors.push(`Page ${index + 1} is invalid.`); continue; }
    const slug = safeString(page.slug).trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.push(`Page ${index + 1} needs a lowercase URL slug.`);
    if (pageSlugs.has(slug)) errors.push(`The page slug “${slug}” is used more than once.`);
    pageSlugs.add(slug);
    if (!safeString(page.title).trim()) errors.push(`Page ${index + 1} needs a title.`);
    if (!Array.isArray(page.blocks)) errors.push(`Page “${safeString(page.title)}” needs a block list.`);
  }

  const services = safeArray<ServiceCategoryContent>(value.services);
  for (const category of services) {
    if (!isRecord(category) || !Array.isArray(category.services)) {
      errors.push("Every service category must contain a services list.");
      continue;
    }
    for (const service of category.services) {
      if (!isRecord(service) || !safeString(service.title).trim()) errors.push("Every service needs a title.");
    }
  }

  const contact = isRecord(value.contact) ? value.contact : {};
  const email = safeString(contact.email).trim();
  if (email && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) errors.push("Contact email is not valid.");

  const checkUrl = (url: string, label: string) => {
    if (!url) return;
    try {
      const parsed = new URL(url);
      if (!new Set(["http:", "https:", "mailto:"]).has(parsed.protocol)) errors.push(`${label} must use HTTP, HTTPS, or mailto.`);
    } catch {
      errors.push(`${label} must be a valid URL.`);
    }
  };
  const checkHttpUrl = (url: string, label: string) => {
    if (!url) return;
    try {
      const parsed = new URL(url);
      if (!new Set(["http:", "https:"]).has(parsed.protocol)) errors.push(`${label} must use HTTP or HTTPS.`);
    } catch {
      errors.push(`${label} must be a valid HTTP or HTTPS URL.`);
    }
  };
  const checkPageHref = (url: string, label: string) => {
    if (!url) return;
    if ((url.startsWith("/") && !url.startsWith("//")) || url.startsWith("#")) return;
    checkUrl(url, label);
  };
  if (isRecord(value.site)) {
    checkHttpUrl(safeString(value.site.canonicalUrl), "Canonical URL");
    checkHttpUrl(safeString(value.site.socialImage), "Social sharing image");
  }
  if (isRecord(value.contact)) {
    checkHttpUrl(safeString(value.contact.resume), "Resume URL");
    checkHttpUrl(safeString(value.contact.bookingUrl), "Booking URL");
    for (const social of safeArray(value.contact.socials)) {
      if (isRecord(social)) checkUrl(safeString(social.href), `Social link ${safeString(social.label)}`);
    }
  }
  for (const project of projects) {
    if (!isRecord(project) || !isRecord(project.links)) continue;
    for (const [key, url] of Object.entries(project.links)) {
      if (typeof url === "string") checkUrl(url, `Project ${safeString(project.title)} ${key} link`);
    }
    for (const custom of safeArray(project.links.custom)) {
      if (isRecord(custom)) checkUrl(safeString(custom.href), `Project ${safeString(project.title)} custom link`);
    }
  }
  for (const page of safeArray<ContentPage>(value.pages)) {
    if (!isRecord(page)) continue;
    for (const block of safeArray<ContentBlock>(page.blocks)) {
      if (!isRecord(block)) continue;
      checkPageHref(safeString(block.href), `Page ${safeString(page.title)} link`);
      if (safeString(block.type) === "video" && safeString(block.embedUrl)) {
        try {
          const embed = new URL(safeString(block.embedUrl));
          const validEmbed = embed.protocol === "https:" && (
            ((embed.hostname === "www.youtube-nocookie.com" || embed.hostname === "www.youtube.com") && embed.pathname.startsWith("/embed/")) ||
            (embed.hostname === "player.vimeo.com" && embed.pathname.startsWith("/video/"))
          );
          if (!validEmbed) errors.push(`Page ${safeString(page.title)} has an unsupported video embed URL.`);
        } catch {
          errors.push(`Page ${safeString(page.title)} has an invalid video embed URL.`);
        }
      }
      for (const item of safeArray(block.items)) {
        if (isRecord(item)) checkPageHref(safeString(item.href), `Page ${safeString(page.title)} link item`);
      }
    }
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, document: value as unknown as PortfolioDocument };
}

/** Owner-only draft data is projected to the public API before publishing. */
export function publicProjection(document: PortfolioDocument): PortfolioDocument {
  const visible = (value: { visibility?: Visibility }) => value.visibility === "published";
  return {
    ...document,
    about: {
      ...document.about,
      experience: document.about.experience.filter(visible).map((entry) => ({ ...entry, visibility: "published" as const, verificationNote: "" })),
      education: document.about.education.filter(visible).map((entry) => ({ ...entry, visibility: "published" as const, verificationNote: "" })),
      supportingBlocks: document.about.supportingBlocks,
    },
    projects: document.projects.filter(visible).map((project) => ({
      ...project,
      visibility: "published" as const,
      details: { ...project.details, ownerNotes: "", verificationNotes: "" },
    })),
    services: document.services.filter(visible).map((category) => ({
      ...category,
      visibility: "published" as const,
      services: category.services.filter(visible).map((service) => ({ ...service, visibility: "published" as const })),
    })),
    pages: document.pages.filter(visible).map((page) => ({ ...page, visibility: "published" as const })),
    contact: {
      ...document.contact,
      socials: document.contact.socials.filter(visible).map((social) => ({ ...social, visibility: "published" as const })),
    },
  };
}

/** Convert the central CMS document back into the project's existing app model. */
export function toRuntimeProjects(document: PortfolioDocument, includeUnpublished = false) {
  return document.projects
    .filter((project) => includeUnpublished || project.visibility === "published")
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((project, index) => ({
      id: project.id,
      title: project.title,
      category: project.category,
      kind: project.kind,
      year: project.year,
      role: project.role || undefined,
      services: project.services,
      stack: project.technologies,
      summary: project.summary || undefined,
      overview: project.description || undefined,
      challenge: project.details.problem || undefined,
      solution: project.details.solution || undefined,
      outcome: project.details.outcome || undefined,
      responsibilities: project.details.features.length ? project.details.features : undefined,
      process: project.details.technicalApproach || undefined,
      mobileScreens: project.mobileScreens.map(({ src, caption, alt }) => ({ src, caption: caption || alt })),
      icon: project.icon || project.cover,
      cover: project.cover || project.icon,
      coverAlt: project.coverAlt,
      coverFocalX: project.coverFocalX,
      coverFocalY: project.coverFocalY,
      metrics: [],
      gallery: project.gallery.map(({ src, caption, alt, focalX, focalY }) => ({ src, caption: caption || alt, alt, focalX, focalY })),
      live: project.links.live || undefined,
      repo: project.links.repository || undefined,
      showSource: Boolean(project.links.repository),
      depth: project.featured ? 3 as const : 2 as const,
      index: String(index + 1).padStart(2, "0"),
      developmentStatus: project.developmentStatus,
      releaseStatus: project.releaseStatus,
      slug: project.slug,
      featured: project.featured,
      displayOrder: project.displayOrder,
    }));
}

export function findProject(document: PortfolioDocument, idOrSlug: string) {
  return document.projects.find((project) => project.id === idOrSlug || project.slug === idOrSlug);
}

export function normalizeVisibility(value: unknown): Visibility {
  return value === "published" || value === "archived" || value === "review" ? value : "draft";
}

export function readTextList(value: string): string[] {
  return value.split(/\r?\n|,/).map((item) => item.trim()).filter(Boolean);
}

export function cloneDocument(document: PortfolioDocument): PortfolioDocument {
  return structuredClone(document);
}

export function safeContentString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function safeContentArray<T>(value: unknown): T[] {
  return safeArray<T>(value);
}

export function removeVisibility<T extends { visibility?: Visibility }>(item: T) {
  const { visibility: _visibility, ...rest } = item;
  return rest;
}

export function runtimeServices(document: PortfolioDocument, includeUnpublished = false) {
  return document.services
    .filter((category) => includeUnpublished || category.visibility === "published")
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((category) => ({
      ...category,
      services: category.services
        .filter((service) => includeUnpublished || service.visibility === "published")
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((service) => ({
          id: service.id,
          title: service.title,
          description: service.shortDescription || service.description,
          deliverables: service.deliverables,
          turnaround: service.pricingNote || undefined,
          actionLabel: service.actionLabel,
          action: service.action,
          featured: service.featured,
        })),
    }));
}
