import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreFooter } from "@/components/store/footer";
import { SearchForm, StoreHeader } from "@/components/store/header";
import { ProductGrid } from "@/components/store/product-card";
import { StoreProvider } from "@/components/store/store-provider";
import type { StoreProfile } from "@/lib/api/schemas";
import { contrastRatio } from "@/lib/format/color";
import { platformLegalHref } from "@/lib/legal/links";
import { PREVIEW_BANNER_COLORS } from "@/lib/theme/preview";
import type { StoreContext } from "@/lib/tenancy/store-href";
import { homeSections, heroContent } from "@/lib/theme/sections";
import { GRID_CLASSES } from "@/lib/theme/tokens";
import { HOSTILE, makeProduct, makeTheme } from "@/test/theme-fixtures";
import { Hero } from "./hero";
import { HomeSections } from "./home-sections";
import { PreviewBanner } from "./preview-banner";

const TOKEN = "tok.en_-1";

const profile = (overrides: Partial<StoreProfile> = {}): StoreProfile => ({
  slug: "acme",
  name: "Acme",
  description: "Loja de testes",
  logoUrl: null,
  primaryColor: null,
  contactEmail: "contato@acme.com.br",
  contactPhone: "+55 45 99999-0000",
  customDomain: null,
  redirectToSlug: null,
  theme: null,
  banners: [],
  testMode: false,
  onlinePayments: true,
  ...overrides,
});

const ctxOf = (overrides: Partial<StoreContext> = {}): StoreContext => ({ slug: "acme", mode: "path", preview: null, ...overrides });

function render(node: React.ReactNode, ctx: StoreContext = ctxOf()): string {
  return renderToStaticMarkup(
    <StoreProvider value={{ slug: ctx.slug, mode: ctx.mode, preview: ctx.preview, name: "Acme", contactPhone: null, contactEmail: null, testMode: false, onlinePayments: true, privacyHref: platformLegalHref(ctx.mode, "privacidade") }}>{node}</StoreProvider>,
  );
}

const hostileProfile = profile({ name: HOSTILE, description: HOSTILE, contactEmail: "contato@acme.com.br" });

/** Hostile markup must only ever appear escaped */
function expectEscaped(html: string) {
  expect(html).not.toContain("<img src=x");
  expect(html).not.toContain("onerror=alert(1)>");
  expect(html).not.toContain("<script>alert");
}

describe("StoreHeader variants", () => {
  it("renders the classic header by default", () => {
    const html = render(<StoreHeader profile={profile()} ctx={ctxOf()} />);
    expect(html).toContain('data-header="left"');
    expect(html).toContain('id="q"');
    expect(html).toContain('href="/acme"');
    expect(html).toContain('href="/acme/carrinho"');
  });

  it("centered: logo in the middle, desktop and mobile search", () => {
    const html = render(<StoreHeader profile={profile()} ctx={ctxOf()} variant="centered" />);
    expect(html).toContain('data-header="centered"');
    expect(html).toContain('id="q"');
    expect(html).toContain('id="q-mobile"');
    expect(html.indexOf('id="q"')).toBeLessThan(html.indexOf("Acme"));
  });

  it("minimal: search tucked into a native <details> (no JavaScript)", () => {
    const html = render(<StoreHeader profile={profile()} ctx={ctxOf()} variant="minimal" />);
    expect(html).toContain('data-header="minimal"');
    expect(html).toContain("<details");
    expect(html).toContain('aria-label="Buscar produtos"');
  });

  it("escapes a hostile store name in every variant", () => {
    for (const variant of ["left", "centered", "minimal"] as const) {
      const html = render(<StoreHeader profile={hostileProfile} ctx={ctxOf()} variant={variant} />);
      expectEscaped(html);
      expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    }
  });

  it("keeps the preview token on every link and on the search form", () => {
    const ctx = ctxOf({ preview: TOKEN });
    for (const variant of ["left", "centered", "minimal"] as const) {
      const html = render(<StoreHeader profile={profile()} ctx={ctx} variant={variant} />, ctx);
      expect(html).toContain(`href="/acme?preview=${TOKEN}"`);
      expect(html).toContain(`href="/acme/carrinho?preview=${TOKEN}"`);
      expect(html).toContain(`<input type="hidden" name="preview" value="${TOKEN}"/>`);
    }
    expect(render(<SearchForm ctx={ctxOf()} id="q" />)).not.toContain('name="preview"');
  });
});

describe("Hero variants", () => {
  const heroOf = (style: "banner" | "split" | "centered", extra: Partial<Parameters<typeof makeTheme>[0]> = {}) =>
    heroContent(makeTheme({ layout: { ...makeTheme().layout, hero: style }, hero: { headline: HOSTILE, subheadline: HOSTILE, ctaLabel: HOSTILE }, ...extra }), "Acme")!;

  it.each(["banner", "split", "centered"] as const)("%s: one h1, a CTA to the catalog, plain-text content", (style) => {
    const html = render(<Hero hero={heroOf(style)} profile={profile()} />);
    expect(html).toContain(`data-hero="${style}"`);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="#produtos"');
    expect(html).toContain("img src=x onerror=alert(1)");
    expectEscaped(html);
  });

  it("uses the logo when there is one, and a typographic initial otherwise (split)", () => {
    const withLogo = render(<Hero hero={heroOf("split")} profile={profile({ logoUrl: "https://cdn.example.com/logo.png" })} />);
    expect(withLogo).toContain("https://cdn.example.com/logo.png");
    const without = render(<Hero hero={heroOf("split")} profile={profile({ name: "zeta loja" })} />);
    expect(without).not.toContain("<img");
    expect(without).toContain(">Z<");
  });

  it("omits the subheadline when absent", () => {
    const hero = heroContent(makeTheme({ hero: { headline: "Oi", subheadline: null, ctaLabel: "Ir" } }), "Acme")!;
    expect(render(<Hero hero={hero} profile={profile()} />)).not.toContain("opacity-90");
  });
});

describe("ProductGrid: card and grid variants", () => {
  const products = [makeProduct(1, HOSTILE), makeProduct(2)];

  it.each(["flat", "bordered", "shadow", "overlay"] as const)("%s cards render name and price as escaped text", (card) => {
    const html = render(<ProductGrid products={products} ctx={ctxOf()} card={card} grid="grid-3" />);
    expect(html).toContain(`data-card="${card}"`);
    expect(html).toContain('data-grid="grid-3"');
    expect(html).toContain(GRID_CLASSES["grid-3"]);
    expect(html).toContain("R$");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expectEscaped(html);
    expect(html).toContain('href="/acme/produto/00000000-0000-4000-8000-000000000002"');
  });

  it("overlay puts name and price over the image on a dark gradient (and nowhere else)", () => {
    const html = render(<ProductGrid products={[makeProduct(2)]} ctx={ctxOf()} card="overlay" />);
    expect(html).toContain("from-black/85");
    expect(html).toContain("text-[#ffffff]"); // literal white: Tailwind's text-white follows the theme surface (dark on dark themes)
    expect(html).not.toContain("text-white");
    expect((html.match(/P2/g) ?? []).length).toBeGreaterThanOrEqual(2); // heading + aria labels, but only one visible h3
    expect(html.match(/<h3/g)).toHaveLength(1);
  });

  it("every grid variant has its column classes; list is one column of horizontal cards", () => {
    for (const grid of ["grid-2", "grid-3", "grid-4", "list"] as const) {
      const html = render(<ProductGrid products={products} ctx={ctxOf()} grid={grid} />);
      expect(html).toContain(GRID_CLASSES[grid]);
      expect(html).toContain(`data-grid="${grid}"`);
    }
    const list = render(<ProductGrid products={products} ctx={ctxOf()} grid="list" card="overlay" />);
    expect(list).toContain("flex-row");
    expect(list).not.toContain("from-black/85"); // list never overlays text on the image
  });

  it("the default grid is the original one", () => {
    const html = render(<ProductGrid products={products} ctx={ctxOf()} />);
    expect(html).toContain("grid-cols-2 sm:grid-cols-3 lg:grid-cols-4");
    expect(html).toContain('data-card="bordered"');
  });

  it("keeps the preview on product links", () => {
    const html = render(<ProductGrid products={[makeProduct(2)]} ctx={ctxOf({ preview: TOKEN })} />);
    expect(html).toContain(`href="/acme/produto/00000000-0000-4000-8000-000000000002?preview=${TOKEN}"`);
  });
});

describe("StoreFooter variants", () => {
  it("simple: name, description and contact only", () => {
    const html = render(<StoreFooter profile={profile()} ctx={ctxOf()} />);
    expect(html).toContain('data-footer="simple"');
    expect(html).toContain("https://wa.me/5545999990000");
    expect(html).not.toContain("Navegue");
  });

  it("columns: adds store navigation that keeps the preview", () => {
    const html = render(<StoreFooter profile={profile()} ctx={ctxOf({ preview: TOKEN })} variant="columns" />);
    expect(html).toContain('data-footer="columns"');
    expect(html).toContain("Navegue");
    expect(html).toContain(`href="/acme/pedido?preview=${TOKEN}"`);
    expect(html).toContain("mailto:contato@acme.com.br");
  });

  it("links the platform privacy policy: relative in path mode, absolute on a custom domain", () => {
    for (const variant of ["simple", "columns"] as const) {
      expect(render(<StoreFooter profile={profile()} ctx={ctxOf()} variant={variant} />), variant).toContain('href="/privacidade"');
    }
    const custom = render(<StoreFooter profile={profile()} ctx={ctxOf({ mode: "custom_domain" })} />);
    expect(custom).toMatch(/href="https?:\/\/[^"]+\/privacidade"/);
    expect(custom).not.toContain('href="/privacidade"');
  });

  it("escapes hostile descriptions and drops the contact column without contacts", () => {
    for (const variant of ["simple", "columns"] as const) {
      const html = render(<StoreFooter profile={profile({ description: HOSTILE, contactEmail: null, contactPhone: null })} ctx={ctxOf()} variant={variant} />);
      expectEscaped(html);
      expect(html).not.toContain("Fale com a loja");
    }
  });
});

describe("HomeSections", () => {
  const sectionsHtml = (theme = makeTheme(), products = [makeProduct(1), makeProduct(2), makeProduct(3), makeProduct(4), makeProduct(5)], storeProfile = profile()) => {
    const sections = homeSections(theme, { products, profile: storeProfile });
    return render(<HomeSections sections={sections} ctx={ctxOf()} theme={theme} />);
  };

  it("renders sections in the theme's order", () => {
    const html = sectionsHtml(makeTheme({ sections: ["contact", "about", "featured", "benefits"] }));
    const order = ["contact", "about", "featured", "benefits"].map((key) => html.indexOf(`data-section="${key}"`));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("featured shows the first products with a 'Ver todos' link to the catalog", () => {
    const html = sectionsHtml(makeTheme({ sections: ["featured"] }));
    expect(html).toContain("Ver todos");
    expect(html).toContain('href="#produtos"');
    expect((html.match(/data-card=/g) ?? []).length).toBe(4);
  });

  it("escapes hostile about, benefit and hero strings (after theme parsing and in raw form)", () => {
    const theme = makeTheme({ about: HOSTILE, benefits: [{ title: HOSTILE, text: HOSTILE }], sections: ["about", "benefits"] });
    expectEscaped(sectionsHtml(theme));
    expect(sectionsHtml(theme)).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("omits empty sections entirely", () => {
    const html = sectionsHtml(makeTheme({ about: null, benefits: [], sections: ["about", "benefits", "featured"] }), [], profile({ description: null }));
    expect(html).toBe("");
  });

  it("contact links are safe wa.me / mailto links", () => {
    const html = sectionsHtml(makeTheme({ sections: ["contact"] }));
    expect(html).toContain('href="https://wa.me/5545999990000"');
    expect(html).toContain('href="mailto:contato@acme.com.br"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

describe("PreviewBanner", () => {
  it("shows the unsaved-design label", () => {
    expect(render(<PreviewBanner />)).toContain("Pré-visualização do design (não salvo)");
  });

  it("uses literal colors, independent of the theme (regression: text-white became dark on dark themes)", () => {
    const html = render(<PreviewBanner />);
    // Tailwind's white/gray utilities are re-pointed to theme tokens inside `.store-themed`: none may be used here
    expect(html).not.toMatch(/class="[^"]*\b(text-white|text-gray-\d+|bg-white|bg-gray-\d+)\b/);
    expect(html).toContain("background:#111827");
    expect(html).toContain("color:#ffffff");
    expect(contrastRatio(PREVIEW_BANNER_COLORS.color, PREVIEW_BANNER_COLORS.background)).toBeGreaterThanOrEqual(7);
  });
});
