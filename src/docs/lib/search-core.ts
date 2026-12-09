/** Client-safe part of the search: types and the MiniSearch wrapper. The index itself is built at build time. */
import MiniSearch from "minisearch";

export interface SearchEntry {
  id: string;
  /** Page title, or "API reference" for operations */
  title: string;
  heading: string;
  text: string;
  url: string;
  group: string;
}

export interface SearchHit extends SearchEntry {
  snippet: string;
}

/** Lowercase and accent-insensitive: "configuracao" finds "configuração". Used for indexing and for queries. */
const normalize = (term: string): string => term.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const OPTIONS = {
  fields: ["heading", "title", "text"],
  storeFields: ["title", "heading", "text", "url", "group"],
  searchOptions: { boost: { heading: 3, title: 2 }, prefix: true, fuzzy: 0.2, combineWith: "AND" as const },
  // Keep identifiers such as Idempotency-Key, X-Total-Count or /v1/public/resolve searchable as words and as a whole
  tokenize: (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean),
  processTerm: (term: string) => normalize(term),
};

export function snippetFor(text: string, terms: string[]): string {
  const lower = normalize(text);
  const positions = terms.map((term) => lower.indexOf(normalize(term))).filter((position) => position >= 0);
  const start = Math.max(0, (positions.length ? Math.min(...positions) : 0) - 40);
  const slice = text.slice(start, start + 160).trim();
  return `${start > 0 ? "…" : ""}${slice}${start + 160 < text.length ? "…" : ""}`;
}

export function createSearch(entries: SearchEntry[]): (query: string, limit?: number) => SearchHit[] {
  const index = new MiniSearch<SearchEntry>({ ...OPTIONS, idField: "id" });
  index.addAll(entries);
  return (query, limit = 8) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return [];
    return index.search(trimmed).slice(0, limit).map((result) => {
      const entry = result as unknown as SearchEntry & { terms: string[] };
      return { ...entry, snippet: snippetFor(entry.text, result.terms) };
    });
  };
}
