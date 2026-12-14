import type { StoreBanner } from "@/lib/api/schemas";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";

/** Turns the pages of the store into real addresses for the way the visitor reached it (slug prefix, preview token). External links stay as they are. */
export function resolveBannerLinks(banners: readonly StoreBanner[], ctx: StoreContext) {
  return banners.map((banner) => ({
    ...banner,
    link: banner.link ? { external: banner.link.external, href: banner.link.external ? banner.link.href : storeHref(ctx, banner.link.href) } : null,
  }));
}
