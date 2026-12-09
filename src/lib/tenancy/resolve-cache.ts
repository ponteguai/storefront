import type { ResolveOutcome, ResolveQuery, StoreResolver } from "./api-resolver";

export interface ResolveCacheOptions {
  /** How long a `found` answer is reused. */
  ttlMs?: number;
  /** How long an unknown host/slug is reused. Short: a tenant who just activated a domain must not wait a minute. */
  notFoundTtlMs?: number;
  /** How long a failure is remembered, so a struggling API is not hammered. */
  errorTtlMs?: number;
  /** A `found` answer may still be served this long after it expired, while the API keeps failing. */
  staleMs?: number;
  maxEntries?: number;
  now?: () => number;
}

interface Entry {
  outcome: ResolveOutcome;
  expiresAt: number;
  staleUntil: number;
}

const keyOf = (query: ResolveQuery) => `${query.host ?? ""}|${query.slug ?? ""}`;

/**
 * Best-effort in-memory layer in front of the resolver, one per server instance. It is an optimisation, never a source
 * of truth: on a serverless platform every instance has its own copy and any of them can be recycled at any moment, and
 * the shared layer is the API's CDN (`Cache-Control: s-maxage`). Correctness holds because entries are keyed by the
 * full host + slug query and live at most `ttlMs` (a store is never served for another host).
 *
 * Next's data cache is NOT usable here: `proxy.ts` runs outside the patched `fetch` (verified with `next start`: `next:
 * { revalidate }` stores nothing), so this layer and the API's CDN are what absorb the traffic.
 *
 * Unknown hosts and slugs are cached too (30 s would be too long for them, hence `notFoundTtlMs`): they are the
 * cheapest way to flood the API's per-IP limit. The map is bounded and concurrent lookups for a key share one request.
 */
export function createCachedResolver(inner: StoreResolver, options: ResolveCacheOptions = {}): StoreResolver {
  const ttlMs = options.ttlMs ?? 30_000;
  const notFoundTtlMs = options.notFoundTtlMs ?? 10_000;
  const errorTtlMs = options.errorTtlMs ?? 5_000;
  const staleMs = options.staleMs ?? 10 * 60_000;
  const maxEntries = options.maxEntries ?? 500;
  const now = options.now ?? Date.now;

  const entries = new Map<string, Entry>();
  const inflight = new Map<string, Promise<ResolveOutcome>>();

  function remember(key: string, entry: Entry): void {
    entries.delete(key);
    entries.set(key, entry);
    if (entries.size <= maxEntries) return;
    const current = now();
    for (const [candidate, existing] of entries) {
      if (existing.staleUntil < current) entries.delete(candidate);
    }
    // Still full: drop the oldest insertions
    for (const candidate of entries.keys()) {
      if (entries.size <= maxEntries) break;
      entries.delete(candidate);
    }
  }

  async function load(key: string, query: ResolveQuery): Promise<ResolveOutcome> {
    const outcome = await inner(query);
    const current = now();

    if (outcome.status === "found") {
      remember(key, { outcome, expiresAt: current + ttlMs, staleUntil: current + ttlMs + staleMs });
      return outcome;
    }
    if (outcome.status === "not_found") {
      remember(key, { outcome, expiresAt: current + notFoundTtlMs, staleUntil: current + notFoundTtlMs });
      return outcome;
    }

    const previous = entries.get(key);
    if (previous && previous.outcome.status === "found" && previous.staleUntil > current) {
      // Keep serving the last good answer for a while and retry the API soon
      remember(key, { ...previous, expiresAt: current + errorTtlMs });
      return previous.outcome;
    }
    const retryMs = Math.min((outcome.retryAfterSeconds ?? 0) * 1000, 60_000);
    remember(key, { outcome, expiresAt: current + Math.max(errorTtlMs, retryMs), staleUntil: current + errorTtlMs });
    return outcome;
  }

  return (query) => {
    const key = keyOf(query);
    const hit = entries.get(key);
    if (hit && hit.expiresAt > now()) return Promise.resolve(hit.outcome);

    const pending = inflight.get(key);
    if (pending) return pending;
    const promise = load(key, query).finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  };
}
