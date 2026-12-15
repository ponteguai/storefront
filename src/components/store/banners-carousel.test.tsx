import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BannersCarousel } from "@/components/store/banners-carousel";
import { bannerLinkOrNull, parseBanners, storeProfileSchema } from "@/lib/api/schemas";
import { resolveBannerLinks } from "@/lib/banners";

const raw = (changes: Record<string, unknown> = {}) => ({
  id: "banner-aaaa",
  imageUrl: "https://cdn.example.com/a.jpg",
  mobileImageUrl: "https://cdn.example.com/a-m.jpg",
  alt: "Coleção de perfumes",
  title: null,
  text: null,
  ctaLabel: null,
  link: null,
  tone: "dark",
  position: "right",
  ...changes,
});

describe("banner parsing", () => {
  it("accepts an https address or a page of the store as the link, and drops anything else", () => {
    expect(bannerLinkOrNull("/perfumes?marca=dior")).toEqual({ href: "/perfumes?marca=dior", external: false });
    expect(bannerLinkOrNull("https://wa.me/5545999990000")).toEqual({ href: "https://wa.me/5545999990000", external: true });
    for (const value of ["javascript:alert(1)", "//evil.example.com", "http://loja.example.com", "/\\evil", "perfumes", "", null]) expect(bannerLinkOrNull(value), String(value)).toBeNull();
  });

  it("drops a banner with an unusable picture or without a description, keeps the others, and caps at six", () => {
    const banners = parseBanners([raw(), raw({ id: "x", imageUrl: "http://cdn.example.com/a.jpg" }), raw({ id: "y", alt: "  " }), null, "nope", raw({ id: "banner-bbbb" })]);
    expect(banners.map((banner) => banner.id)).toEqual(["banner-aaaa", "banner-bbbb"]);
    expect(parseBanners(Array.from({ length: 9 }, (_, index) => raw({ id: `banner-${index}` })))).toHaveLength(6);
    expect(parseBanners(undefined)).toEqual([]);
    expect(parseBanners("nope")).toEqual([]);
  });

  it("drops a button label that has no link, and an insecure phone picture", () => {
    const [banner] = parseBanners([raw({ title: "Oferta", ctaLabel: "Ver", mobileImageUrl: "http://cdn.example.com/m.jpg" })]);
    expect(banner).toMatchObject({ ctaLabel: null, link: null, mobileImageUrl: null });
    expect(parseBanners([raw({ title: "Oferta", ctaLabel: "Ver", link: "/perfumes" })])[0]).toMatchObject({ ctaLabel: "Ver", link: { href: "/perfumes", external: false } });
  });

  it("is part of the store profile, and older APIs without the field have none", () => {
    const profile = { slug: "acme", name: "Acme" };
    expect(storeProfileSchema.parse(profile).banners).toEqual([]);
    expect(storeProfileSchema.parse({ ...profile, banners: [raw()] }).banners).toHaveLength(1);
  });
});

describe("resolveBannerLinks", () => {
  const banners = parseBanners([raw({ link: "/perfumes" }), raw({ id: "banner-bbbb", link: "https://wa.me/1" }), raw({ id: "banner-cccc" })]);

  it("prefixes pages of the store with the slug in path mode and keeps external links as they are", () => {
    const resolved = resolveBannerLinks(banners, { slug: "acme", mode: "path", preview: null });
    expect(resolved.map((banner) => banner.link)).toEqual([{ href: "/acme/perfumes", external: false }, { href: "https://wa.me/1", external: true }, null]);
  });

  it("uses the plain path on a custom domain", () => {
    expect(resolveBannerLinks(banners, { slug: "acme", mode: "custom_domain", preview: null })[0]!.link).toEqual({ href: "/perfumes", external: false });
  });
});

describe("BannersCarousel", () => {
  const render = (items: Record<string, unknown>[]) =>
    renderToStaticMarkup(<BannersCarousel banners={resolveBannerLinks(parseBanners(items), { slug: "acme", mode: "path", preview: null })} />);

  it("renders nothing without banners and has no controls for a single one", () => {
    expect(render([])).toBe("");
    const single = render([raw()]);
    expect(single).toContain('aria-roledescription="carousel"');
    expect(single).not.toContain("Próximo destaque");
  });

  it("draws the text and an external button over a decorative picture, with desktop and phone sources", () => {
    const html = render([raw({ title: "Compre no atacado", text: "Fale com a gente", ctaLabel: "WhatsApp", link: "https://wa.me/1" }), raw({ id: "banner-bbbb" })]);
    expect(html).toContain("Compre no atacado");
    expect(html).toContain('href="https://wa.me/1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('srcSet="https://cdn.example.com/a.jpg"');
    expect(html).toContain('src="https://cdn.example.com/a-m.jpg"');
    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(2);
    expect(html.match(/loading="eager"/g)).toHaveLength(1);
    expect(html).toContain("Próximo destaque");
  });

  it("makes a picture that carries its own text a link named by its description", () => {
    const html = render([raw({ link: "/perfumes", alt: "Promoção de inverno" })]);
    expect(html).toMatch(/<a [^>]*href="\/acme\/perfumes"[^>]*>\s*<picture>[\s\S]*?alt="Promoção de inverno"/);
  });

  it("makes the whole banner the link when it has a title and a link but no button", () => {
    const html = render([raw({ title: "Oferta", link: "/perfumes" })]);
    expect(html).toMatch(/<a [^>]*href="\/acme\/perfumes"[^>]*>[\s\S]*Oferta/);
    expect(html.match(/<a /g)).toHaveLength(1);
  });
});
