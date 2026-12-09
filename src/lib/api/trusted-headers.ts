import { isIP } from "node:net";

export const FRONTEND_TOKEN_HEADER = "x-frontend-token";
export const CLIENT_IP_HEADER = "x-client-ip";

type Env = Record<string, string | undefined>;
type HeaderReader = (name: string) => string | null | undefined;

/** One IPv4 or IPv6 address, nothing else (no list, port, brackets, zone id or whitespace inside). */
export function parseSingleIp(value: string | null | undefined): string | null {
  const candidate = value?.trim();
  if (!candidate || candidate.length > 45 || candidate.includes("%")) return null;
  return isIP(candidate) === 0 ? null : candidate;
}

/** First entry of a forwarded-for style list, validated. A garbage first entry yields null (later ones are proxies). */
const firstAddress = (value: string | null | undefined): string | null => parseSingleIp(value?.split(",")[0]);

const onVercel = (env: Env): boolean => !!env.VERCEL && env.VERCEL !== "0";

/**
 * The buyer's address as seen by a trustworthy edge, or null when this deployment has none.
 *
 * - On Vercel (`VERCEL` is set by the platform) the edge writes the address itself: `x-vercel-forwarded-for` is
 *   authoritative (`x-forwarded-for` carries the same value but is overwritten by a proxy placed in front of Vercel).
 *   Vercel does not forward addresses supplied by the client.
 * - Self-hosted behind a proxy that **overwrites** `x-forwarded-for`: only with `TRUST_FORWARDED_FOR=true`.
 * - Anywhere else (a bare `next start`, local dev) every forwarding header is client-controlled, so there is no address.
 */
export function resolveClientIp(read: HeaderReader, env: Env): string | null {
  if (onVercel(env)) return firstAddress(read("x-vercel-forwarded-for")) ?? firstAddress(read("x-forwarded-for"));
  if (env.TRUST_FORWARDED_FOR?.trim().toLowerCase() === "true") return firstAddress(read("x-forwarded-for"));
  return null;
}

/**
 * Only the shared secret, no address: the API puts such calls in a separate, generous bucket for "the trusted frontend"
 * (the server's own egress IP, shared by every visitor). The value is a constant, so unlike the per-buyer pair it does
 * not fragment Next's fetch cache (every buyer's cached read has the same key). Empty when the token is unset.
 */
export function frontendTokenHeaders(env: Env): Record<string, string> {
  const token = env.FRONTEND_TRUST_TOKEN?.trim();
  return token ? { [FRONTEND_TOKEN_HEADER]: token } : {};
}

/**
 * Token + the buyer's address: the API rate-limits the call by that IP instead. Empty (never a partial pair) unless
 * `FRONTEND_TRUST_TOKEN` is set AND a trustworthy client address exists (callers then fall back to the token alone).
 *
 * Only for calls that are NOT shared through Next's data cache: the address varies the fetch cache key, so adding it
 * to a cached catalog read would give every buyer a private cache entry.
 */
export function buildTrustedFrontendHeaders(read: HeaderReader, env: Env): Record<string, string> {
  const base = frontendTokenHeaders(env);
  if (!base[FRONTEND_TOKEN_HEADER]) return {};
  const ip = resolveClientIp(read, env);
  if (!ip) return {};
  return { ...base, [CLIENT_IP_HEADER]: ip };
}
