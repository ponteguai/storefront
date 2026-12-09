import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { paginationModel } from "@/lib/pagination";
import type { StoreContext } from "@/lib/tenancy/store-href";
import { Pagination } from "./pagination";

const ctx = (overrides: Partial<StoreContext> = {}): StoreContext => ({ slug: "acme", mode: "path", preview: null, ...overrides });
const render = (page: number, total: number | null, hasMore: boolean, q = "", c: StoreContext = ctx()) =>
  renderToStaticMarkup(<Pagination model={paginationModel({ page, total, hasMore })} q={q} ctx={c} />);

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((match) => (match[1] ?? "").replace(/&amp;/g, "&"));

describe("Pagination", () => {
  it("is an accessible nav with the current page marked and no dead links", () => {
    const html = render(3, 100, true);
    expect(html).toContain('<nav aria-label="Paginação"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain("(página atual)");
    expect(html).toContain('aria-label="Ir para a página 1"');
    expect(hrefs(html)).toEqual(["/acme?pagina=2", "/acme", "/acme?pagina=2", "/acme?pagina=4", "/acme?pagina=5", "/acme?pagina=4"]);
    expect(html).toContain('rel="prev"');
    expect(html).toContain('rel="next"');
  });

  it("first page has no 'Anterior' link, last page has no 'Próxima' link", () => {
    const first = render(1, 100, true);
    expect(first).not.toContain("Anterior");
    expect(first).toContain("Próxima");
    const last = render(5, 100, false);
    expect(last).not.toContain("Próxima");
    expect(last).toContain("Anterior");
    expect(hrefs(last).every((href) => !href.includes("pagina=6"))).toBe(true);
  });

  it("keeps the search term (and the preview token) on every link", () => {
    const links = hrefs(render(2, 100, true, "tênis & meia", ctx({ preview: "tok-1" })));
    expect(links.length).toBeGreaterThan(3);
    for (const href of links) {
      expect(href).toContain("q=t%C3%AAnis+%26+meia");
      expect(href).toContain("preview=tok-1");
    }
  });

  it("uses host-mode URLs (custom domain) without the slug", () => {
    const links = hrefs(render(2, 100, true, "", ctx({ mode: "custom_domain" })));
    expect(links).toContain("/?pagina=3");
    expect(links.every((href) => !href.startsWith("/acme"))).toBe(true);
  });

  it("without a total: previous/next and the current page only", () => {
    const html = render(2, null, true);
    expect(hrefs(html)).toEqual(["/acme", "/acme?pagina=3"]);
    expect(html).toContain("Página 2");
  });

  it("renders nothing for a single page, or for a page beyond the last one", () => {
    expect(render(1, 10, false)).toBe("");
    expect(render(1, null, false)).toBe("");
    expect(render(9, 50, false)).toBe("");
  });

  it("collapses long ranges with a hidden ellipsis", () => {
    const html = render(10, 24 * 20, true);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("…");
    expect(hrefs(html)).toContain("/acme?pagina=20");
  });
});
