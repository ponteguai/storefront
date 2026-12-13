import { siteConfig } from "@/docs/lib/site";
import { readTenancyConfig } from "@/lib/tenancy/hosts";
import type { StoreMode } from "@/lib/tenancy/store-href";

export type LegalPage = "privacidade" | "termos";

export const LEGAL_PAGES: ReadonlyArray<{ page: LegalPage; label: string; title: string }> = [
  { page: "privacidade", label: "Privacidade", title: "Política de Privacidade" },
  { page: "termos", label: "Termos", title: "Termos de Uso" },
];

/**
 * Link to a platform legal page from a store page. In path mode the store shares the platform host, so a relative link
 * works; on a custom domain (and in development, where a pinned store owns the whole host) the page only exists on the
 * platform, so the link is absolute: `https://<PLATFORM_DOMAIN>`, or the documentation's own site URL without one.
 */
export function platformLegalHref(
  mode: StoreMode,
  page: LegalPage,
  platformDomain: string | null = readTenancyConfig().platformDomain,
  fallbackBase: string = siteConfig.siteUrl,
): string {
  if (mode === "path") return `/${page}`;
  const base = platformDomain ? `https://${platformDomain}` : fallbackBase;
  return `${base}/${page}`;
}
