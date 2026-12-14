import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PortfolioDocument } from "./schema";
import { createInitialDraft, publicProjection, toRuntimeProjects, runtimeServices, validateDocument } from "./schema";
import { isCmsConfigured, publicMediaUrl, supabase } from "./supabase";

export interface PortfolioContentValue {
  document: PortfolioDocument;
  projects: ReturnType<typeof toRuntimeProjects>;
  services: ReturnType<typeof runtimeServices>;
  loading: boolean;
  source: "static" | "published" | "preview";
  includeUnpublished: boolean;
}

const fallbackDocument = publicProjection(createInitialDraft());
const PortfolioContentContext = createContext<PortfolioContentValue>({
  document: fallbackDocument,
  projects: toRuntimeProjects(fallbackDocument),
  services: runtimeServices(fallbackDocument),
  loading: false,
  source: "static",
  includeUnpublished: false,
});

function resolveMedia(value: unknown, previewUrls?: Record<string, string>): unknown {
  if (typeof value === "string") {
    const match = /^media:\/\/([0-9a-f-]{36})$/i.exec(value);
    if (!match) return value;
    return previewUrls?.[match[1]] ?? publicMediaUrl(match[1]);
  }
  if (Array.isArray(value)) return value.map((entry) => resolveMedia(entry, previewUrls));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, resolveMedia(entry, previewUrls)]));
}

export function PortfolioProvider({
  children,
  initialDocument,
  previewUrls,
  loadPublished = true,
  includeUnpublished = false,
}: {
  children: ReactNode;
  initialDocument?: PortfolioDocument;
  previewUrls?: Record<string, string>;
  loadPublished?: boolean;
  includeUnpublished?: boolean;
}) {
  const [document, setDocument] = useState<PortfolioDocument>(() => initialDocument ?? fallbackDocument);
  const [loading, setLoading] = useState(loadPublished && !initialDocument && isCmsConfigured);
  const [source, setSource] = useState<PortfolioContentValue["source"]>(initialDocument ? "preview" : "static");

  useEffect(() => {
    if (!loadPublished || initialDocument || !isCmsConfigured || !supabase) return;
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("published_portfolio")
          .select("document")
          .eq("id", "default")
          .maybeSingle();
        if (!active) return;
        if (error) {
          // A missing table/configuration is not a blank screen: the approved
          // static portfolio remains the public fallback until setup is complete.
          console.warn("Published portfolio could not be loaded; using the bundled public content.", error.message);
          return;
        }
        if (!data?.document) return;
        const parsed = validateDocument(data.document);
        if (!parsed.ok) {
          console.error("Published portfolio data did not match the supported schema.", parsed.errors);
          return;
        }
        setDocument(parsed.document);
        setSource("published");
      } catch (cause) {
        if (active) console.warn("Published portfolio could not be loaded; using the bundled public content.", cause);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [initialDocument, loadPublished]);

  const value = useMemo<PortfolioContentValue>(() => {
    const displayDocument = resolveMedia(document, previewUrls) as PortfolioDocument;
    return {
      document: displayDocument,
      projects: toRuntimeProjects(displayDocument, includeUnpublished),
      services: runtimeServices(displayDocument, includeUnpublished),
      loading,
      source,
      includeUnpublished,
    };
  }, [document, includeUnpublished, loading, previewUrls, source]);

  return <PortfolioContentContext.Provider value={value}>{children}</PortfolioContentContext.Provider>;
}

export function usePortfolioContent() {
  return useContext(PortfolioContentContext);
}

export function getDefaultPublicContent() {
  return fallbackDocument;
}
