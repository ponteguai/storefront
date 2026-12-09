export function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    switch (char) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      default:
        return "&quot;";
    }
  });
}

export function buildSitemapXml(urls: string[]): string {
  const entries = urls.map((url) => `  <url><loc>${escapeXml(url)}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildRobotsTxt(options: { sitemapUrl: string | null; disallow: string[] }): string {
  return ["User-agent: *", "Allow: /", ...options.disallow.map((path) => `Disallow: ${path}`), "", ...(options.sitemapUrl ? [`Sitemap: ${options.sitemapUrl}`] : []), ""].join("\n");
}

/** Meta description of a store: its own description (one line, ≤ 200 chars) or a generic sentence. */
export function describeStore(description: string | null | undefined, name: string): string {
  return description?.replace(/\s+/g, " ").trim().slice(0, 200) || `Compre online na ${name}.`;
}

/**
 * `<title>` of the catalog page. The first, unfiltered page is the store's home: it must have a title of its own (the
 * store name as-is: the layout's "%s | Store" template would repeat the name). Search and later pages extend it.
 */
export function catalogTitle(q: string, page: number, storeName: string): string | { absolute: string } {
  if (q) return `Busca: ${q}`;
  if (page > 1) return `Página ${page}`;
  return { absolute: storeName };
}

/**
 * Canonical and prev/next URLs of a catalog page. Every page is canonical to itself (page 1 is the plain store URL);
 * rel=prev/next only point to pages that exist; search results and pages beyond the last one are `noindex`
 * (an out-of-range page is canonical to the last page).
 */
export function catalogLinks(input: {
  q: string;
  page: number;
  model: { prev: number | null; next: number | null; outOfRange: boolean; lastPage: number | null };
  url: (q: string, page: number) => string;
}): { canonical: string; previous?: string; next?: string; noindex: boolean } {
  const { q, page, model, url } = input;
  if (model.outOfRange && model.lastPage !== null) return { canonical: url(q, model.lastPage), noindex: true };
  return {
    canonical: url(q, page),
    ...(model.prev !== null ? { previous: url(q, model.prev) } : {}),
    ...(model.next !== null ? { next: url(q, model.next) } : {}),
    noindex: q !== "",
  };
}
