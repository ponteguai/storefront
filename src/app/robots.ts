import type { MetadataRoute } from "next";
import { siteConfig } from "@/docs/lib/site";

/**
 * robots.txt of the platform host (path mode). Store hosts get their own, see s/[slug]/robots.txt. The root of this host is
 * the public documentation site, which is indexable and has its own sitemap.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/*/carrinho", "/*/checkout", "/*/pedido"] }],
    sitemap: `${siteConfig.siteUrl}/sitemap.xml`,
  };
}
