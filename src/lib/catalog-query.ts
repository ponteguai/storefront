export const MAX_QUERY_LENGTH = 100;
export const MAX_PAGE = 5000;

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));

/** `?q=` (≤ 100 chars, the API limit) and `?pagina=` (1..5000) from a page's search params. */
export function parseCatalogQuery(searchParams: Record<string, string | string[] | undefined>): { q: string; page: number } {
  const q = first(searchParams.q).replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
  const page = Number.parseInt(first(searchParams.pagina), 10);
  return { q, page: Number.isFinite(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1 };
}

/** Store-relative path of a catalog page: `/`, `/?pagina=2`, `/?q=tenis&pagina=2` (page 1 has no `pagina`). */
export function catalogPath(q: string, page: number): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("pagina", String(page));
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
