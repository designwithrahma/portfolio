import { useEffect } from "react";
import { DesktopShell } from "@/components/portfolio/DesktopShell";
import { PORTFOLIO_CONFIG } from "@/config/portfolio";
import { PortfolioProvider, usePortfolioContent } from "@/cms/PortfolioProvider";
import { AdminApp, AdminPreviewRoute } from "@/admin/AdminApp";

function PublicPortfolio() {
  const { document: content } = usePortfolioContent();
  useEffect(() => {
    const { site } = content;
    window.document.title = site.title || PORTFOLIO_CONFIG.seo.title;
    const setMeta = (selector: string, attribute: "name" | "property", key: string, value: string) => {
      let element = window.document.head.querySelector<HTMLMetaElement>(selector);
      if (!element && value) {
        element = window.document.createElement("meta");
        element.setAttribute(attribute, key);
        window.document.head.appendChild(element);
      }
      if (element && value) element.content = value;
    };
    setMeta('meta[name="description"]', "name", "description", site.description || PORTFOLIO_CONFIG.seo.description);
    setMeta('meta[property="og:title"]', "property", "og:title", site.title || site.brandName);
    setMeta('meta[property="og:description"]', "property", "og:description", site.description);
    setMeta('meta[property="og:image"]', "property", "og:image", site.socialImage);
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", site.title || site.brandName);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", site.description);
    setMeta('meta[name="twitter:card"]', "name", "twitter:card", site.socialImage ? "summary_large_image" : "summary");

    let canonical = window.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (site.canonicalUrl) {
      if (!canonical) {
        canonical = window.document.createElement("link");
        canonical.rel = "canonical";
        window.document.head.appendChild(canonical);
      }
      canonical.href = site.canonicalUrl;
    } else {
      canonical?.remove();
    }

    if (site.favicon) {
      let icon = window.document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon) {
        icon = window.document.createElement("link");
        icon.rel = "icon";
        window.document.head.appendChild(icon);
      }
      icon.href = site.favicon;
    }
    const robots = window.document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (robots) robots.remove();
  }, [content]);
  return <DesktopShell />;
}

export default function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/admin/preview") return <AdminPreviewRoute />;
  if (path === "/admin") return <AdminApp />;
  return <PortfolioProvider><PublicPortfolio /></PortfolioProvider>;
}
