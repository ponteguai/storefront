import type { MetadataRoute } from "next";
import { docHref, loadDocs, loadManual, manualHref } from "@/docs/lib/content";
import { siteConfig } from "@/docs/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    "/docs",
    "/manual",
    "/reference/public",
    "/privacidade",
    "/termos",
    ...loadDocs().map((doc) => docHref(doc.slug)),
    ...loadManual().map((doc) => manualHref(doc.slug)),
  ];
  return paths.map((path) => ({ url: `${siteConfig.siteUrl}${path}` }));
}
