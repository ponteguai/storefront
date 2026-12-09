import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isApiError, type CallOptions } from "@/lib/api/client";
import type { Product, StoreProfile } from "@/lib/api/schemas";
import { serverApi } from "@/lib/api/server-client";
import { trustedFrontendHeaders } from "@/lib/server/trusted-frontend";
import { isProductId } from "@/lib/cart/model";
import { PAGE_SIZE } from "@/lib/pagination";
import { parseHost, parseSlug, readTenancyConfig } from "@/lib/tenancy/hosts";
import { STORE_MODE_HEADER } from "@/lib/tenancy/headers";
import { isStoreMode, storeHref, type StoreContext } from "@/lib/tenancy/store-href";
import type { StoreTheme } from "@/lib/theme/schema";
import { PREVIEW_HEADER, parsePreviewToken } from "@/lib/theme/preview";

export type Loaded<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "unavailable"; retryAfterSeconds: number | null };

async function load<T>(run: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (isApiError(error)) {
      if (error.status === 404) return { ok: false, reason: "not_found" };
      // 429 from SSR (the server shares one IP), 5xx, timeouts: a friendly retry page, never a crash
      return { ok: false, reason: "unavailable", retryAfterSeconds: error.retryAfterSeconds };
    }
    return { ok: false, reason: "unavailable", retryAfterSeconds: null };
  }
}

/**
 * How this request reached the store. Set by the proxy: without it the request did not come through the
 * public URL space (e.g. a direct hit on an internal `/s/...` URL), so it is a 404.
 */
export async function readStoreContext(slugParam: string): Promise<StoreContext | null> {
  const slug = parseSlug(slugParam);
  const mode = (await headers()).get(STORE_MODE_HEADER);
  return slug && isStoreMode(mode) ? { slug, mode } : null;
}

export type PreviewState =
  | { status: "ok"; token: string; theme: StoreTheme | null }
  | { status: "expired" | "unavailable"; token: string };

/**
 * Design preview (`?preview=<token>`): the proxy validated the token's shape and passes it in a header. It is resolved
 * through the API without any cache, once per request. Null when the request is not a preview.
 */
export const getPreview = cache(async (slug: string): Promise<PreviewState | null> => {
  const raw = (await headers()).get(PREVIEW_HEADER);
  if (!raw) return null;
  const token = parsePreviewToken(raw);
  if (!token) return { status: "expired", token: "invalid" };
  try {
    return { status: "ok", token, theme: await serverApi.getThemePreview(slug, token, { headers: await trustedFrontendHeaders() }) };
  } catch (error) {
    // 401: invalid or expired. Anything else (429, 5xx): the preview just could not be loaded
    return { status: isApiError(error) && error.status === 401 ? "expired" : "unavailable", token };
  }
});

export const getStoreContext = cache(async (slugParam: string): Promise<StoreContext> => {
  const ctx = await readStoreContext(slugParam);
  if (!ctx) notFound();
  const preview = await getPreview(ctx.slug);
  return { ...ctx, preview: preview?.status === "ok" ? preview.token : null };
});

/** The theme in effect: the previewed one when the preview is valid, otherwise the saved one (or null: default look). */
export async function resolveTheme(slug: string, saved: StoreTheme | null): Promise<StoreTheme | null> {
  const preview = await getPreview(slug);
  return preview?.status === "ok" ? preview.theme : saved;
}

/** `scheme://host[:port]` of this request, from validated headers. */
export async function getRequestOrigin(): Promise<string> {
  const list = await headers();
  const host = parseHost(list.get("host"));
  const platformDomain = readTenancyConfig().platformDomain;
  const forwarded = list.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const protocol = platformDomain ? "https" : forwarded === "http" || forwarded === "https" ? forwarded : "http";
  if (!host) return `${protocol}://localhost`;
  return `${protocol}://${host.hostname}${host.port ? `:${host.port}` : ""}`;
}

/** Absolute URL of a store page, preferring the store's own domain when it has one (canonical, sitemaps, Open Graph). */
export function absoluteStoreUrl(ctx: StoreContext, origin: string, profile: Pick<StoreProfile, "customDomain"> | null, path = "/"): string {
  // Canonical/sitemap URLs never carry a preview token
  const publicCtx: StoreContext = { ...ctx, preview: null };
  if (profile?.customDomain && ctx.mode !== "custom_domain" && readTenancyConfig().platformDomain) {
    return `https://${profile.customDomain}${storeHref({ ...publicCtx, mode: "custom_domain" }, path)}`;
  }
  return `${origin}${storeHref(publicCtx, path)}`;
}

export const loadProfile = cache((slug: string): Promise<Loaded<StoreProfile>> =>
  load(() => serverApi.getStore(slug, { next: { revalidate: 60, tags: [`store:${slug}`] } })),
);

export const loadProducts = cache(
  (slug: string, q: string, page: number): Promise<Loaded<{ products: Product[]; hasMore: boolean; total: number | null }>> =>
    load(async () => {
      // One extra row tells whether another page exists even when the API sends no X-Total-Count
      const query = { q: q || undefined, limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE };
      // A search is per buyer and unbounded in variety: it skips the shared data cache and is rate limited by the
      // buyer's IP (trusted headers vary the cache key, so they are never sent on the cached catalog reads below)
      const call: CallOptions = q
        ? { cache: "no-store", headers: await trustedFrontendHeaders() }
        : { next: { revalidate: 30, tags: [`store:${slug}`, `products:${slug}`] } };
      const { items, total } = await serverApi.listProducts(slug, query, call);
      return { products: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE, total };
    }),
);

export const loadProduct = cache((slug: string, id: string): Promise<Loaded<Product>> => {
  if (!isProductId(id)) return Promise.resolve({ ok: false, reason: "not_found" });
  return load(() => serverApi.getProduct(slug, id.toLowerCase(), { next: { revalidate: 30, tags: [`store:${slug}`, `products:${slug}`] } }));
});
