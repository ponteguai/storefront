export interface TenancyConfig {
  /** Domain the platform serves itself (`<platform>/<slug>`). Null in development. */
  platformDomain: string | null;
  /** Development only: pins one store to localhost, so `/` is its catalog. */
  devStoreSlug: string | null;
}

/** Slugs the API reserves: they can never be a store, so they never need a lookup. */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "about", "account", "admin", "api", "app", "assets", "auth", "billing", "blog",   "cart", "cdn",
  "checkout", "dashboard", "docs", "health", "help", "internal", "login", "logout", "mail", "manual", "mcp",
  "metrics", "oauth", "openapi", "pricing", "privacidade", "privacy", "public", "reference", "register", "settings", "signup", "static",
  "status", "support", "termos", "terms", "webhook", "webhooks", "www", "_next",
]);

/**
 * First path segments of the public documentation site served at the root of the platform host (`/` is its landing page).
 * Every one of them is a reserved slug, so no store can be named like a documentation page.
 */
export const DOCS_SEGMENTS: ReadonlySet<string> = new Set([
  "docs", "manual", "reference", "openapi", "privacidade", "termos", "search-index.json", "sitemap.xml", "icon.svg",
]);

/** Next serves the docs icon at a content-hashed URL (`/icon-<hash>.svg`), which can never be a store slug either. */
const DOCS_ICON_RE = /^icon-[a-z0-9]{4,}\.svg$/;

export const isDocsSegment = (segment: string): boolean => DOCS_SEGMENTS.has(segment) || DOCS_ICON_RE.test(segment);

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_RE = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const NON_PUBLIC_SUFFIXES = new Set(["local", "localhost", "internal", "test", "example", "invalid", "lan", "home", "corp"]);

/** Returns the lowercase slug when it can be a store slug (same rules as the API), otherwise null. */
export function parseSlug(value: string | null | undefined): string | null {
  const slug = value?.trim().toLowerCase();
  if (!slug || !SLUG_RE.test(slug) || slug.includes("--") || RESERVED_SLUGS.has(slug)) return null;
  return slug;
}

export interface ParsedHost {
  /** Lowercase, without port or trailing dot; IPv6 keeps its brackets. */
  hostname: string;
  port: string | null;
  isIp: boolean;
}

/** Parses a Host header value. Anything that is not a plain hostname or IP literal (with optional port) is null. */
export function parseHost(raw: string | null | undefined): ParsedHost | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (!value || value.length > 260) return null;

  let hostname: string;
  let port: string | null = null;

  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    if (end < 0) return null;
    const rest = value.slice(end + 1);
    if (rest !== "" && !/^:\d{1,5}$/.test(rest)) return null;
    const inner = value.slice(1, end);
    if (!inner || !/^[0-9a-f:.]+$/.test(inner) || !inner.includes(":")) return null;
    return { hostname: `[${inner}]`, port: rest ? rest.slice(1) : null, isIp: true };
  }

  const colon = value.lastIndexOf(":");
  if (colon >= 0) {
    port = value.slice(colon + 1);
    if (!/^\d{1,5}$/.test(port)) return null;
    hostname = value.slice(0, colon);
  } else {
    hostname = value;
  }
  hostname = hostname.replace(/\.$/, "");
  if (!hostname || hostname.length > 253) return null;

  if (IPV4_RE.test(hostname)) {
    const valid = hostname.split(".").every((part) => Number(part) <= 255);
    return valid ? { hostname, port, isIp: true } : null;
  }
  if (!hostname.split(".").every((label) => LABEL_RE.test(label))) return null;
  return { hostname, port, isIp: false };
}

/** `https://loja.example.com:8443/`, `loja.example.com`, `LOJA.example.com.` -> `loja.example.com`. Null when empty. */
export function normalizePlatformDomain(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const withoutScheme = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split("/")[0] ?? "";
  return parseHost(withoutScheme)?.hostname ?? null;
}

export function readTenancyConfig(env: Record<string, string | undefined> = process.env): TenancyConfig {
  return {
    platformDomain: normalizePlatformDomain(env.PLATFORM_DOMAIN),
    devStoreSlug: parseSlug(env.DEV_STORE_SLUG),
  };
}

export type HostClass =
  /** The platform host itself: the first path segment is the slug (or there is no store at all). */
  | { kind: "platform" }
  /** Development: every request on localhost belongs to `DEV_STORE_SLUG`. */
  | { kind: "pinned"; slug: string }
  | { kind: "custom"; hostname: string }
  /** Not a host any store can be served from (includes every `<x>.<platform>` host): rendered as an unknown store. */
  | { kind: "invalid" };

const isLoopbackName = (hostname: string) => hostname === "localhost";

function isPublicCustomHostname(parsed: ParsedHost): boolean {
  if (parsed.isIp) return false;
  const labels = parsed.hostname.split(".");
  const tld = labels[labels.length - 1] ?? "";
  return labels.length >= 2 && TLD_RE.test(tld) && !NON_PUBLIC_SUFFIXES.has(tld);
}

/**
 * Decides how a request host maps to a store, mirroring the API's own classification:
 * the platform host (path mode), a tenant's custom domain, or (development) localhost. Any other host under the
 * platform domain is invalid: stores are not served from platform subdomains.
 */
export function classifyHost(rawHost: string | null | undefined, config: TenancyConfig): HostClass {
  const host = parseHost(rawHost);
  if (!host) return { kind: "invalid" };
  const { platformDomain, devStoreSlug } = config;

  if (platformDomain === null) {
    if (host.isIp || isLoopbackName(host.hostname)) {
      return devStoreSlug ? { kind: "pinned", slug: devStoreSlug } : { kind: "platform" };
    }
    return isPublicCustomHostname(host) ? { kind: "custom", hostname: host.hostname } : { kind: "invalid" };
  }

  if (host.hostname === platformDomain || host.hostname === `www.${platformDomain}`) return { kind: "platform" };

  if (host.hostname.endsWith(`.${platformDomain}`)) return { kind: "invalid" };

  return isPublicCustomHostname(host) ? { kind: "custom", hostname: host.hostname } : { kind: "invalid" };
}
