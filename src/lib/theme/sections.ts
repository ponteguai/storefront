import type { Product, StoreProfile } from "@/lib/api/schemas";
import { mailtoLink, waLink } from "@/lib/format/phone";
import type { SectionKey, StoreTheme } from "./schema";

export const FEATURED_COUNT = 4;

export type HomeSection =
  | { key: "featured"; products: Product[] }
  | { key: "about"; text: string }
  | { key: "benefits"; items: StoreTheme["benefits"] }
  | { key: "contact"; whatsapp: string | null; mailto: string | null; email: string | null };

/**
 * The home sections to render after the hero, in the theme's order. A section without content is dropped
 * (no products for `featured`, no text for `about` — the store description is the fallback —, no benefits, no
 * WhatsApp/e-mail for `contact`) instead of rendering an empty block.
 */
export function homeSections(
  theme: StoreTheme | null,
  context: { products: Product[]; profile: Pick<StoreProfile, "description" | "contactPhone" | "contactEmail"> },
): HomeSection[] {
  if (!theme) return [];
  const result: HomeSection[] = [];
  for (const key of theme.sections satisfies SectionKey[]) {
    switch (key) {
      case "featured":
        if (context.products.length > 0) result.push({ key, products: context.products.slice(0, FEATURED_COUNT) });
        break;
      case "about": {
        const text = theme.about ?? (context.profile.description?.replace(/\s+/g, " ").trim() || null);
        if (text) result.push({ key, text });
        break;
      }
      case "benefits":
        if (theme.benefits.length > 0) result.push({ key, items: theme.benefits.slice(0, 4) });
        break;
      case "contact": {
        const whatsapp = waLink(context.profile.contactPhone);
        const mailto = mailtoLink(context.profile.contactEmail);
        if (whatsapp || mailto) result.push({ key, whatsapp, mailto, email: mailto ? context.profile.contactEmail : null });
        break;
      }
    }
  }
  return result;
}

export interface HeroContent {
  style: Exclude<StoreTheme["layout"]["hero"], "none">;
  headline: string;
  subheadline: string | null;
  ctaLabel: string;
}

/** The hero of the home page, or null when the theme has none. Empty texts fall back to the store name / "Ver produtos". */
export function heroContent(theme: StoreTheme | null, storeName: string): HeroContent | null {
  if (!theme || theme.layout.hero === "none") return null;
  return {
    style: theme.layout.hero,
    headline: theme.hero.headline || storeName,
    subheadline: theme.hero.subheadline,
    ctaLabel: theme.hero.ctaLabel || "Ver produtos",
  };
}
