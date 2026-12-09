import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/format/color";
import { apiOriginFrom, buildCsp, parseOrigins, previewFrameAncestors } from "@/lib/security/csp";
import { storeHref } from "@/lib/tenancy/store-href";
import { makeProduct as product, makeTheme } from "@/test/theme-fixtures";
import { PREVIEW_HEADER, parsePreviewToken, withPreview } from "./preview";
import { parseStoreTheme, type StoreTheme } from "./schema";
import { FEATURED_COUNT, heroContent, homeSections } from "./sections";
import { DEFAULT_LAYOUT, DENSITY_TOKENS, FONT_STACKS, GRID_CLASSES, RADIUS_TOKENS, layoutOf, themeToCssVars } from "./tokens";

const profile = { description: "Descrição da loja", contactPhone: "+55 45 99999-0000", contactEmail: "contato@loja.com.br" };

describe("parseStoreTheme", () => {
  it("accepts a valid API theme and normalizes colors", () => {
    const parsed = parseStoreTheme({ ...makeTheme(), palette: { primary: "#1D4ED8", background: "#F8FAFC", surface: "#FFFFFF", text: "#111827" } });
    expect(parsed?.palette).toEqual({ primary: "#1d4ed8", accent: null, background: "#f8fafc", surface: "#ffffff", text: "#111827", muted: null });
  });

  it("returns null (the default look) for null, garbage, a wrong version or invalid colors", () => {
    expect(parseStoreTheme(null)).toBeNull();
    expect(parseStoreTheme(undefined)).toBeNull();
    expect(parseStoreTheme("theme")).toBeNull();
    expect(parseStoreTheme({ ...makeTheme(), version: 2 })).toBeNull();
    expect(parseStoreTheme({ ...makeTheme(), palette: { ...makeTheme().palette, primary: "red" } })).toBeNull();
    expect(parseStoreTheme({ ...makeTheme(), palette: { ...makeTheme().palette, text: "#fff" } })).toBeNull();
  });

  it("falls back per field when a value is not in the allowed list", () => {
    const parsed = parseStoreTheme({ ...makeTheme(), fontPair: "comic", radius: "huge", layout: { ...makeTheme().layout, card: "3d", hero: "video" } });
    expect(parsed).toMatchObject({ fontPair: "modern-sans", radius: "md", layout: { card: "bordered", hero: "none", header: "left" } });
  });

  it("strips markup characters and limits text lengths", () => {
    const parsed = parseStoreTheme({
      ...makeTheme(),
      hero: { headline: "<img src=x onerror=alert(1)>Oi" + "x".repeat(200), subheadline: "<script>alert(1)</script>", ctaLabel: "<b>Ver</b>" },
      about: "a <b>b</b>",
    });
    expect(parsed?.hero.headline).not.toMatch(/[<>]/);
    expect(parsed?.hero.headline.length).toBeLessThanOrEqual(80);
    expect(parsed?.hero.subheadline).not.toMatch(/[<>]/);
    expect(parsed?.hero.ctaLabel).toBe("b Ver /b");
    expect(parsed?.about).not.toMatch(/[<>]/);
  });

  it("drops unknown/duplicate sections and empty or surplus benefits", () => {
    const parsed = parseStoreTheme({
      ...makeTheme(),
      sections: ["about", "about", "video", "featured"],
      benefits: [{ title: "", text: "x" }, ...Array.from({ length: 6 }, (_, i) => ({ title: `B${i}`, text: "t" }))],
    });
    expect(parsed?.sections).toEqual(["about", "featured"]);
    expect(parsed?.benefits).toHaveLength(4);
    expect(parsed?.benefits[0]?.title).toBe("B0");
  });
});

describe("themeToCssVars", () => {
  it("without a theme: exactly the classic accent trio from primaryColor (the look does not change)", () => {
    expect(themeToCssVars(null, "#0f766e")).toEqual({ "--brand": "#0f766e", "--brand-foreground": "#ffffff", "--brand-text": "#0f766e" });
    expect(themeToCssVars(null, null)["--brand"]).toBe("#1d4ed8");
    expect(themeToCssVars(null, "red; x:y")["--brand"]).toBe("#1d4ed8");
    expect(layoutOf(null)).toEqual(DEFAULT_LAYOUT);
  });

  it("maps the palette, with accent falling back to primary and a computed readable onPrimary", () => {
    const vars = themeToCssVars(makeTheme(), null);
    expect(vars["--brand"]).toBe("#1d4ed8");
    expect(vars["--sf-accent"]).toBe("#1d4ed8");
    expect(vars["--brand-foreground"]).toBe("#ffffff");
    expect(vars["--sf-bg"]).toBe("#f8fafc");
    expect(vars["--sf-surface"]).toBe("#ffffff");
    expect(vars["--sf-text"]).toBe("#111827");
    expect(themeToCssVars(makeTheme({ palette: { ...makeTheme().palette, primary: "#facc15", accent: "#0ea5e9" } }), null)).toMatchObject({
      "--brand-foreground": "#000000",
      "--sf-accent": "#0ea5e9",
    });
  });

  it("maps radius, density and font pairs", () => {
    expect(themeToCssVars(makeTheme({ radius: "none" }), null)).toMatchObject({ "--sf-radius-button": "0px", "--sf-radius-card": "0px" });
    expect(themeToCssVars(makeTheme({ radius: "sm" }), null)).toMatchObject({ "--sf-radius-button": "4px", "--sf-radius-control": "4px" });
    expect(themeToCssVars(makeTheme({ radius: "md" }), null)).toMatchObject({ "--sf-radius-card": "8px" });
    expect(themeToCssVars(makeTheme({ radius: "lg" }), null)).toMatchObject({ "--sf-radius-card": "16px", "--sf-radius-button": "16px" });
    expect(themeToCssVars(makeTheme({ radius: "full" }), null)).toMatchObject({ "--sf-radius-button": "9999px", "--sf-radius-card": "24px" });
    expect(RADIUS_TOKENS.full.control).toBe("12px");

    expect(themeToCssVars(makeTheme({ density: "compact" }), null)["--sf-gap"]).toBe(DENSITY_TOKENS.compact.gap);
    expect(themeToCssVars(makeTheme({ density: "spacious" }), null)["--sf-section"]).toBe(DENSITY_TOKENS.spacious.section);
    // comfortable is the classic spacing
    expect(DENSITY_TOKENS.comfortable).toMatchObject({ gapSm: "0.75rem", gap: "1rem", pad: "0.75rem", mainY: "1.5rem" });

    for (const pair of Object.keys(FONT_STACKS) as StoreTheme["fontPair"][]) {
      const vars = themeToCssVars(makeTheme({ fontPair: pair }), null);
      expect(vars["--sf-font-body"]).toBe(FONT_STACKS[pair].body);
      expect(vars["--sf-font-heading"]).toBe(FONT_STACKS[pair].heading);
      // system stacks only: never a quoted webfont without fallbacks, never a URL
      expect(FONT_STACKS[pair].body).toMatch(/(sans-serif|serif)$/);
      expect(FONT_STACKS[pair].heading).toMatch(/(sans-serif|serif|monospace)$/);
      expect(FONT_STACKS[pair].heading).not.toMatch(/url\(|http/);
    }
    expect(FONT_STACKS["classic-serif"].heading).not.toBe(FONT_STACKS.tech.heading);
  });

  it("keeps every text and brand color AA on light, dark and awkward palettes", () => {
    const palettes = [
      makeTheme().palette,
      { primary: "#f59e0b", accent: "#38bdf8", background: "#0f172a", surface: "#1e293b", text: "#f1f5f9", muted: "#94a3b8" },
      { primary: "#ffff00", accent: null, background: "#ffffff", surface: "#fafafa", text: "#222222", muted: "#cccccc" },
      { primary: "#222222", accent: null, background: "#101010", surface: "#181818", text: "#eeeeee", muted: "#333333" },
      // unreadable text on purpose: the storefront corrects it
      { primary: "#0000ff", accent: null, background: "#ffffff", surface: "#ffffff", text: "#bbbbbb", muted: null },
    ];
    for (const palette of palettes) {
      const vars = themeToCssVars(makeTheme({ palette }), null);
      const v = (key: `--${string}`) => vars[key] ?? "";
      for (const surface of [v("--sf-bg"), v("--sf-surface")]) {
        for (const key of ["--sf-text", "--sf-text-soft", "--sf-muted", "--brand-text", "--sf-danger", "--sf-success"] as const) {
          expect(contrastRatio(v(key), surface), `${key} on ${surface} for ${palette.primary}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrastRatio(v("--brand-foreground"), v("--brand"))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(v("--sf-border-strong"), v("--sf-surface"))).toBeGreaterThanOrEqual(3);
      // Tints are subtle backgrounds close to the surface (hover states, skeletons, placeholders), never dark blocks
      expect(contrastRatio(v("--sf-tint"), v("--sf-surface"))).toBeLessThan(1.4);
      expect(contrastRatio(v("--sf-border"), v("--sf-surface"))).toBeLessThan(2);
      expect(contrastRatio(v("--sf-text"), v("--sf-tint"))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("only emits plain color/length/font values (nothing that could break out of a style attribute)", () => {
    const vars = themeToCssVars(makeTheme({ palette: { ...makeTheme().palette, accent: "#0ea5e9", muted: "#667788" } }), null);
    for (const [key, value] of Object.entries(vars)) {
      expect(value, key).not.toMatch(/[;{}<>]/);
    }
  });

  it("has a grid class for every variant", () => {
    expect(GRID_CLASSES["grid-4"]).toBe("grid-cols-2 sm:grid-cols-3 lg:grid-cols-4");
    expect(Object.keys(GRID_CLASSES).sort()).toEqual(["grid-2", "grid-3", "grid-4", "list"]);
  });
});

describe("homeSections", () => {
  it("returns nothing without a theme", () => {
    expect(homeSections(null, { products: [product(1)], profile })).toEqual([]);
  });

  it("follows the theme's order and slices featured products", () => {
    const products = Array.from({ length: 10 }, (_, i) => product(i + 1));
    const sections = homeSections(makeTheme({ sections: ["contact", "featured", "about", "benefits"] }), { products, profile });
    expect(sections.map((section) => section.key)).toEqual(["contact", "featured", "about", "benefits"]);
    const featured = sections.find((section) => section.key === "featured");
    expect(featured && featured.key === "featured" && featured.products).toHaveLength(FEATURED_COUNT);
  });

  it("drops sections that have no content", () => {
    const empty = makeTheme({ about: null, benefits: [] });
    expect(homeSections(empty, { products: [], profile: { description: null, contactPhone: null, contactEmail: null } })).toEqual([]);
    expect(homeSections(empty, { products: [product(1)], profile: { description: null, contactPhone: null, contactEmail: null } }).map((s) => s.key)).toEqual(["featured"]);
  });

  it("falls back to the store description for `about`, and builds contact links only when valid", () => {
    const sections = homeSections(makeTheme({ about: null, sections: ["about", "contact"] }), { products: [], profile });
    expect(sections[0]).toEqual({ key: "about", text: "Descrição da loja" });
    expect(sections[1]).toMatchObject({ key: "contact", whatsapp: "https://wa.me/5545999990000", mailto: "mailto:contato@loja.com.br", email: "contato@loja.com.br" });
    const onlyMail = homeSections(makeTheme({ sections: ["contact"] }), { products: [], profile: { ...profile, contactPhone: "abc", contactEmail: "x@y.com?cc=evil@z.com" } });
    expect(onlyMail).toEqual([]);
  });
});

describe("heroContent", () => {
  it("is null without a theme or with hero none", () => {
    expect(heroContent(null, "Loja")).toBeNull();
    expect(heroContent(makeTheme({ layout: { ...makeTheme().layout, hero: "none" } }), "Loja")).toBeNull();
  });

  it("uses the theme texts, falling back to the store name and a default label", () => {
    expect(heroContent(makeTheme(), "Loja")).toEqual({ style: "banner", headline: "Olá", subheadline: "Sub", ctaLabel: "Ver produtos" });
    expect(heroContent(makeTheme({ hero: { headline: "", subheadline: null, ctaLabel: "" } }), "Loja")).toMatchObject({ headline: "Loja", ctaLabel: "Ver produtos" });
  });
});

describe("preview token and link propagation", () => {
  const token = "eyJhbGciOiJIUzI1NiJ9.eyJzIjoiYWNtZSJ9.c2ln-_x";

  it("accepts URL-safe signed tokens only", () => {
    expect(parsePreviewToken(token)).toBe(token);
    expect(parsePreviewToken("a.b_c-d~e")).toBe("a.b_c-d~e");
    for (const bad of ["", null, undefined, "has space", "a<b", 'a"b', "a;b", "x".repeat(12001), "é"]) expect(parsePreviewToken(bad as string)).toBeNull();
    expect(parsePreviewToken("x".repeat(12000))).not.toBeNull();
    expect(PREVIEW_HEADER).toBe("x-storefront-preview");
  });

  it("adds the token to paths, queries and hashes, and leaves paths alone without a token", () => {
    expect(withPreview("/carrinho", token)).toBe(`/carrinho?preview=${token}`);
    expect(withPreview("/?q=tenis&pagina=2", token)).toBe(`/?q=tenis&pagina=2&preview=${token}`);
    expect(withPreview("/#produtos", token)).toBe(`/?preview=${token}#produtos`);
    expect(withPreview("/x?preview=old", token)).toBe(`/x?preview=${token}`);
    expect(withPreview("/carrinho", null)).toBe("/carrinho");
    expect(withPreview("/carrinho", undefined)).toBe("/carrinho");
  });

  it("storeHref keeps the preview on every internal link, in every mode", () => {
    for (const mode of ["path", "custom_domain"] as const) {
      const ctx = { slug: "acme", mode, preview: token };
      const prefix = mode === "path" ? "/acme" : "";
      expect(storeHref(ctx, "/")).toBe(`${prefix || "/"}?preview=${token}`);
      expect(storeHref(ctx, "/carrinho")).toBe(`${prefix}/carrinho?preview=${token}`);
      expect(storeHref(ctx, `/produto/abc`)).toBe(`${prefix}/produto/abc?preview=${token}`);
      expect(storeHref(ctx, "/?q=a&pagina=2")).toBe(`${prefix || "/"}?q=a&pagina=2&preview=${token}`);
      expect(storeHref({ slug: "acme", mode }, "/carrinho")).toBe(`${prefix}/carrinho`);
      expect(storeHref({ slug: "acme", mode, preview: null }, "/carrinho")).toBe(`${prefix}/carrinho`);
    }
  });
});

describe("CSP and frame-ancestors", () => {
  it("parses dashboard origins, dropping anything that is not a plain http(s) origin", () => {
    expect(parseOrigins("https://painel.example.com, http://localhost:3000 ,https://painel.example.com")).toEqual(["https://painel.example.com", "http://localhost:3000"]);
    for (const bad of ["", "   ", "painel.example.com", "ftp://x.com", "https://x.com/path", "https://x.com?a=1", "https://user:pw@x.com", "javascript:alert(1)", "*", "https://x.com;frame-ancestors *"]) {
      expect(parseOrigins(bad), bad).toEqual([]);
    }
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins("https://X.example.com:443")).toEqual(["https://x.example.com"]);
  });

  it("builds frame-ancestors for preview responses: self plus the dashboard origins", () => {
    expect(previewFrameAncestors("https://painel.example.com,https://admin.example.com")).toBe("'self' https://painel.example.com https://admin.example.com");
    expect(previewFrameAncestors(undefined)).toBe("'self'");
    expect(previewFrameAncestors("https://ok.com,evil;frame-ancestors *")).toBe("'self' https://ok.com");
  });

  it("denies framing by default and allows the API in connect-src", () => {
    const csp = buildCsp({ apiOrigin: "https://api.example.com", dev: false });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self' https://api.example.com");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    const preview = buildCsp({ apiOrigin: "https://api.example.com", dev: false, frameAncestors: previewFrameAncestors("https://painel.example.com") });
    expect(preview).toContain("frame-ancestors 'self' https://painel.example.com");
    expect(preview).not.toContain("frame-ancestors 'none'");
    expect(buildCsp({ apiOrigin: "http://localhost:3001", dev: true })).toContain("'unsafe-eval'");
  });

  it("derives the API origin, with a fallback", () => {
    expect(apiOriginFrom("https://api.example.com/v1/x")).toBe("https://api.example.com");
    expect(apiOriginFrom("not a url")).toBe("http://localhost:3001");
    expect(apiOriginFrom(undefined)).toBe("http://localhost:3001");
  });
});
