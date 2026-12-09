import { withPreview } from "@/lib/theme/preview";

export type StoreMode = "path" | "custom_domain";

/** What every link builder needs to know about how the visitor reached the store. */
export interface StoreContext {
  slug: string;
  mode: StoreMode;
  /** A verified design-preview token: kept on every internal link so navigation inside the iframe keeps the theme. */
  preview?: string | null;
}

export function isStoreMode(value: unknown): value is StoreMode {
  return value === "path" || value === "custom_domain";
}

/**
 * The single place that builds internal links. In path mode (`<platform>/<slug>`) every URL carries the slug;
 * on a custom domain (and in development) the store owns the whole host. `path` may carry a query string or hash.
 */
export function storeHref(ctx: StoreContext, path = "/"): string {
  // Collapsing leading slashes keeps a "//host" input from becoming a protocol-relative URL
  const clean = `/${path.replace(/^\/+/, "")}`;
  let href: string;
  if (ctx.mode !== "path") href = clean;
  else {
    const prefix = `/${ctx.slug}`;
    if (clean === "/") href = prefix;
    else href = clean.startsWith("/?") || clean.startsWith("/#") ? `${prefix}${clean.slice(1)}` : `${prefix}${clean}`;
  }
  return withPreview(href, ctx.preview);
}
