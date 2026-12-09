import { parseRetryAfter } from "@/lib/api/client";
import { storefrontSchema, type ResolvedStore } from "@/lib/api/schemas";

export type ResolveOutcome =
  | { status: "found"; store: ResolvedStore }
  | { status: "not_found" }
  | { status: "error"; retryAfterSeconds: number | null };

export interface ResolveQuery {
  host?: string;
  slug?: string;
}

export type StoreResolver = (query: ResolveQuery) => Promise<ResolveOutcome>;

/** `revalidate` of a lookup, matching the API's `s-maxage=30` for a found store. */
export const RESOLVE_REVALIDATE_SECONDS = 30;
// Next rejects tags longer than this (it logs a warning and ignores them)
const MAX_TAG_LENGTH = 256;

/** Revalidation tags of one lookup: `host:<host>` for a custom domain, `slug:<slug>` for a path-mode lookup. */
export function resolveTags(query: ResolveQuery): string[] {
  const tag = query.slug ? `slug:${query.slug}` : query.host ? `host:${query.host}` : null;
  return tag && tag.length <= MAX_TAG_LENGTH ? [tag] : [];
}

/**
 * `GET /v1/public/resolve`, light enough for the proxy: short timeout, never throws.
 *
 * It asks for Next's data cache (`next.revalidate` 30 s, tagged `host:<host>` / `slug:<slug>`). The key is the full URL,
 * so the `host` and `slug` query are part of it and one store's answer can never be served for another host; Next only
 * stores `200` responses, so a 404 (the API's own `s-maxage=10` covers it at its CDN), 429 or 5xx is never kept.
 * Caveat, verified with `next start`: code running in `proxy.ts` is not covered by that cache (nothing is stored), so
 * it is harmless but not relied on; `createCachedResolver` (`resolve-cache.ts`) and the API's CDN do the caching.
 */
export function createApiResolver(
  apiUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs = 3_000,
  extraHeaders: Record<string, string> = {},
): StoreResolver {
  const base = apiUrl.replace(/\/+$/, "");
  return async (query) => {
    const params = new URLSearchParams();
    if (query.host) params.set("host", query.host);
    if (query.slug) params.set("slug", query.slug);
    try {
      const response = await fetchImpl(`${base}/v1/public/resolve?${params.toString()}`, {
        headers: { accept: "application/json", ...extraHeaders },
        next: { revalidate: RESOLVE_REVALIDATE_SECONDS, tags: resolveTags(query) },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 429) {
        return { status: "error", retryAfterSeconds: parseRetryAfter(response.headers.get("retry-after")) };
      }
      if (response.status >= 500) return { status: "error", retryAfterSeconds: null };
      if (!response.ok) return { status: "not_found" };
      const parsed = storefrontSchema.safeParse(await response.json().catch(() => null));
      return parsed.success ? { status: "found", store: parsed.data } : { status: "error", retryAfterSeconds: null };
    } catch {
      return { status: "error", retryAfterSeconds: null };
    }
  };
}
