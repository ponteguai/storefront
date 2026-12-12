import type { ResolvedStore } from "@/lib/api/schemas";
import type { ResolveQuery, StoreResolver } from "./api-resolver";
import { classifyHost, isDocsSegment, parseSlug, type TenancyConfig } from "./hosts";
import { PREVIEW_PARAM } from "@/lib/theme/preview";
import type { StoreMode } from "./store-href";

export interface RouteRequest {
  /** Raw `Host` header. */
  host: string | null;
  pathname: string;
  /** Includes the leading `?`, or is empty. */
  search: string;
}

export type RouteDecision =
  /** Serve `internalPath` (always under `/s/<slug>`); `externalPath` is what the visitor typed, without slug prefix. */
  | { type: "rewrite"; slug: string; mode: StoreMode; externalPath: string; internalPath: string }
  | { type: "redirect"; location: string }
  /** The bare platform host: robots.txt of the platform itself. */
  | { type: "platform-robots" }
  /** The public documentation site at the root of the platform host: its landing page `/` and `DOCS_SEGMENTS` (`/docs/...`, `/manual/...`). */
  | { type: "docs" }
  | { type: "not-found" }
  /** The store has its own frontend: nothing of it is rendered here, the visitor gets a notice pointing to `url`. */
  | { type: "external-frontend"; url: string }
  /** A custom domain that could not be resolved right now (API down or rate limited). */
  | { type: "unavailable"; retryAfterSeconds: number };

const joinPath = (prefix: string, rest: string): string => (rest === "/" ? prefix || "/" : `${prefix}${rest}`);

function canonicalRedirect(store: ResolvedStore, config: TenancyConfig, rest: string, search: string): string | null {
  // Without a platform domain (development) there is no canonical host to move to
  if (config.platformDomain === null || !store.customDomain) return null;
  return `https://${store.customDomain}${joinPath("", rest)}${search}`;
}

/**
 * A store with its own frontend is not served here: every page of it (catalog, cart, checkout, order tracking) shows the
 * notice instead. A design preview, which only the dashboard can sign, is still rendered. Its robots.txt and sitemap
 * have nothing to publish.
 */
function externalFrontend(store: ResolvedStore, path: string, search: string): RouteDecision | null {
  if (!store.externalFrontendUrl || new URLSearchParams(search).has(PREVIEW_PARAM)) return null;
  if (path === "/robots.txt" || path === "/sitemap.xml") return { type: "not-found" };
  return { type: "external-frontend", url: store.externalFrontendUrl };
}

function resolveQueryFor(cls: ReturnType<typeof classifyHost>, config: TenancyConfig, slug?: string): ResolveQuery {
  switch (cls.kind) {
    case "custom":
      return { host: cls.hostname };
    case "pinned":
      return { slug: cls.slug };
    default:
      // The API needs the platform host next to the slug when it has a platform domain configured
      return { slug, ...(config.platformDomain ? { host: config.platformDomain } : {}) };
  }
}

/**
 * Pure routing decision for one request: which store (if any) serves it, whether it must be redirected
 * (former slug, canonical custom domain), and the internal path to rewrite to. All I/O goes through `resolve`.
 */
export async function decideRoute(req: RouteRequest, config: TenancyConfig, resolve: StoreResolver): Promise<RouteDecision> {
  const cls = classifyHost(req.host, config);
  const pathname = req.pathname.startsWith("/") ? req.pathname : `/${req.pathname}`;

  if (cls.kind === "invalid") return { type: "not-found" };

  if (cls.kind === "custom") {
    const outcome = await resolve(resolveQueryFor(cls, config));
    if (outcome.status === "not_found") return { type: "not-found" };
    if (outcome.status === "error") return { type: "unavailable", retryAfterSeconds: outcome.retryAfterSeconds ?? 5 };
    const slug = parseSlug(outcome.store.slug);
    if (!slug) return { type: "not-found" };
    // A store with its own frontend has no custom domain: the host does not serve it
    if (outcome.store.externalFrontendUrl) return { type: "not-found" };
    return rewrite(slug, "custom_domain", pathname);
  }

  if (cls.kind === "platform") {
    if (pathname === "/robots.txt") return { type: "platform-robots" };
    const [, first = "", ...others] = pathname.split("/");
    // Only the platform host serves the documentation: on a custom domain these paths belong to the store
    if (pathname === "/" || isDocsSegment(first)) return { type: "docs" };
    const slug = parseSlug(first);
    if (!slug) return { type: "not-found" };
    const rest = others.length > 0 ? `/${others.join("/")}` : "/";

    const outcome = await resolve(resolveQueryFor(cls, config, slug));
    if (outcome.status === "not_found") return { type: "not-found" };
    if (outcome.status === "found") {
      const external = externalFrontend(outcome.store, rest, req.search);
      if (external) return external;
      const canonical = canonicalRedirect(outcome.store, config, rest, req.search);
      if (canonical) return { type: "redirect", location: canonical };
      const current = parseSlug(outcome.store.redirectToSlug);
      if (current && current !== slug) return { type: "redirect", location: `${joinPath(`/${current}`, rest)}${req.search}` };
    }
    return rewrite(slug, "path", rest);
  }

  // pinned (development): the store owns the whole host, like on a custom domain
  const outcome = await resolve(resolveQueryFor(cls, config));
  if (outcome.status === "not_found") return { type: "not-found" };
  if (outcome.status === "found") {
    const external = externalFrontend(outcome.store, pathname, req.search);
    if (external) return external;
  }
  return rewrite(cls.slug, "custom_domain", pathname);
}

function rewrite(slug: string, mode: StoreMode, externalPath: string): RouteDecision {
  return { type: "rewrite", slug, mode, externalPath, internalPath: joinPath(`/s/${slug}`, externalPath) };
}
