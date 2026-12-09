import type { Product } from "@/lib/api/schemas";
import type { StoreTheme } from "@/lib/theme/schema";

export function makeTheme(overrides: Partial<StoreTheme> = {}): StoreTheme {
  return {
    version: 1,
    palette: { primary: "#1d4ed8", accent: null, background: "#f8fafc", surface: "#ffffff", text: "#111827", muted: null },
    fontPair: "modern-sans",
    radius: "md",
    density: "comfortable",
    layout: { header: "left", hero: "banner", grid: "grid-3", card: "bordered", footer: "simple" },
    hero: { headline: "Olá", subheadline: "Sub", ctaLabel: "Ver produtos" },
    sections: ["featured", "about", "benefits", "contact"],
    about: "Sobre nós",
    benefits: [{ title: "Frete", text: "Todo o Brasil" }],
    ...overrides,
  };
}

export const makeProduct = (n: number, name = `P${n}`): Product => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  sku: "",
  name,
  description: null,
  imageUrls: [],
  priceCents: 1000,
  currency: "BRL",
});

export const HOSTILE = "<img src=x onerror=alert(1)>";
