import { describe, expect, it } from "vitest";
import { catalogPath, parseCatalogQuery } from "./catalog-query";
import { isOptimizableImage } from "./images";
import { serializeJsonLd } from "./json-ld";
import { ORDER_NOTICES, orderTimeline, parseOrderNotice, paymentSummary, shipmentStatusLabel } from "./order-status";
import { paginationModel } from "./pagination";
import { buildRobotsTxt, buildSitemapXml, catalogLinks, catalogTitle, describeStore, escapeXml } from "./seo";

describe("parseCatalogQuery", () => {
  it("trims, collapses whitespace and limits to the API's 100 characters", () => {
    expect(parseCatalogQuery({ q: "  tênis   preto " }).q).toBe("tênis preto");
    expect(parseCatalogQuery({ q: "x".repeat(300) }).q).toHaveLength(100);
    expect(parseCatalogQuery({}).q).toBe("");
  });

  it("clamps the page and tolerates garbage and repeated params", () => {
    expect(parseCatalogQuery({}).page).toBe(1);
    expect(parseCatalogQuery({ pagina: "3" }).page).toBe(3);
    expect(parseCatalogQuery({ pagina: "-4" }).page).toBe(1);
    expect(parseCatalogQuery({ pagina: "abc" }).page).toBe(1);
    expect(parseCatalogQuery({ pagina: "99999" }).page).toBe(5000);
    expect(parseCatalogQuery({ pagina: ["2", "5"], q: ["a", "b"] })).toEqual({ q: "a", page: 2 });
  });
});

describe("isOptimizableImage", () => {
  const hosts = new Set(["cdn.example.com"]);
  it("optimizes only allow-listed https hosts", () => {
    expect(isOptimizableImage("https://cdn.example.com/a.jpg", hosts)).toBe(true);
    expect(isOptimizableImage("https://CDN.example.com/a.jpg", hosts)).toBe(true);
    expect(isOptimizableImage("https://other.example.com/a.jpg", hosts)).toBe(false);
    expect(isOptimizableImage("http://cdn.example.com/a.jpg", hosts)).toBe(false);
    expect(isOptimizableImage("nonsense", hosts)).toBe(false);
    expect(isOptimizableImage("https://cdn.example.com/a.jpg", new Set())).toBe(false);
  });
  it("handles the platform's Supabase public-bucket URLs: optimized only when its host is listed", () => {
    const url = "https://abcdefghijkl.supabase.co/storage/v1/object/public/products/acme/tenis.webp?t=1700000000";
    expect(isOptimizableImage(url, new Set(["abcdefghijkl.supabase.co"]))).toBe(true);
    expect(isOptimizableImage(url, new Set())).toBe(false);
    expect(isOptimizableImage(url, new Set(["other.supabase.co"]))).toBe(false);
  });

  it("never optimizes SVGs (the optimizer rejects them)", () => {
    const hosts = new Set(["cdn.example.com"]);
    expect(isOptimizableImage("https://cdn.example.com/logo.svg", hosts)).toBe(false);
    expect(isOptimizableImage("https://cdn.example.com/logo.SVG?x=1", hosts)).toBe(false);
    expect(isOptimizableImage("https://cdn.example.com/logo.svgz", hosts)).toBe(false);
    expect(isOptimizableImage("https://cdn.example.com/svg/photo.png", hosts)).toBe(true);
  });
});

describe("catalogPath", () => {
  it("builds store-relative catalog paths that keep the search", () => {
    expect(catalogPath("", 1)).toBe("/");
    expect(catalogPath("", 3)).toBe("/?pagina=3");
    expect(catalogPath("tênis & meia", 1)).toBe("/?q=t%C3%AAnis+%26+meia");
    expect(catalogPath("tenis", 2)).toBe("/?q=tenis&pagina=2");
  });

  it("allows deep pages (up to 5000)", () => {
    expect(parseCatalogQuery({ pagina: "4999" }).page).toBe(4999);
    expect(parseCatalogQuery({ pagina: "99999" }).page).toBe(5000);
  });
});

describe("catalogLinks (canonical and rel=prev/next)", () => {
  const url = (q: string, page: number) => `https://loja.example.com${catalogPath(q, page)}`;
  const model = (page: number, totalPages: number) => paginationModel({ page, total: totalPages * 24, hasMore: page < totalPages });

  it("each page is canonical to itself; page 1 is the plain URL", () => {
    expect(catalogLinks({ q: "", page: 1, model: model(1, 5), url }).canonical).toBe("https://loja.example.com/");
    expect(catalogLinks({ q: "", page: 3, model: model(3, 5), url }).canonical).toBe("https://loja.example.com/?pagina=3");
  });

  it("prev/next only point to pages that exist", () => {
    expect(catalogLinks({ q: "", page: 1, model: model(1, 5), url })).toMatchObject({ next: "https://loja.example.com/?pagina=2" });
    expect(catalogLinks({ q: "", page: 1, model: model(1, 5), url }).previous).toBeUndefined();
    const middle = catalogLinks({ q: "", page: 3, model: model(3, 5), url });
    expect(middle.previous).toBe("https://loja.example.com/?pagina=2");
    expect(middle.next).toBe("https://loja.example.com/?pagina=4");
    expect(catalogLinks({ q: "", page: 5, model: model(5, 5), url }).next).toBeUndefined();
    expect(catalogLinks({ q: "", page: 1, model: model(1, 1), url })).toEqual({ canonical: "https://loja.example.com/", noindex: false });
  });

  it("search results keep the term in canonical/prev/next and are noindex", () => {
    const links = catalogLinks({ q: "tenis", page: 2, model: model(2, 3), url });
    expect(links.canonical).toBe("https://loja.example.com/?q=tenis&pagina=2");
    expect(links.previous).toBe("https://loja.example.com/?q=tenis");
    expect(links.next).toBe("https://loja.example.com/?q=tenis&pagina=3");
    expect(links.noindex).toBe(true);
  });

  it("a page beyond the last one is noindex and canonical to the last page", () => {
    const out = catalogLinks({ q: "", page: 9, model: paginationModel({ page: 9, total: 50, hasMore: false }), url });
    expect(out).toEqual({ canonical: "https://loja.example.com/?pagina=3", noindex: true });
  });

  it("without a total it falls back to the has-more flag", () => {
    const links = catalogLinks({ q: "", page: 2, model: paginationModel({ page: 2, total: null, hasMore: true }), url });
    expect(links.previous).toBe("https://loja.example.com/");
    expect(links.next).toBe("https://loja.example.com/?pagina=3");
  });
});

describe("serializeJsonLd", () => {
  it("cannot be broken out of the script element by tenant text", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>", description: "a\u2028b" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>", description: "a\u2028b" });
  });
});

describe("seo", () => {
  it("escapes XML", () => {
    expect(escapeXml(`a&b<c>"d"'e'`)).toBe("a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;");
  });

  it("builds a sitemap with escaped URLs", () => {
    const xml = buildSitemapXml(["https://a.com/", "https://a.com/produto/1?x=1&y=2"]);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain("<loc>https://a.com/</loc>");
    expect(xml).toContain("<loc>https://a.com/produto/1?x=1&amp;y=2</loc>");
  });

  it("builds robots.txt that hides private pages and points to the sitemap", () => {
    const txt = buildRobotsTxt({ sitemapUrl: "https://a.com/sitemap.xml", disallow: ["/carrinho", "/checkout", "/pedido"] });
    expect(txt).toContain("Disallow: /pedido");
    expect(txt).toContain("Sitemap: https://a.com/sitemap.xml");
  });
});

describe("catalog metadata (regression: the home page had no <title>)", () => {
  it("the first unfiltered page is titled with the store name, as-is (no repeated '| Store')", () => {
    expect(catalogTitle("", 1, "Loja Demo")).toEqual({ absolute: "Loja Demo" });
  });

  it("never returns undefined, so it can never override the layout default with nothing", () => {
    for (const [q, page] of [["", 1], ["", 2], ["tênis", 1], ["tênis", 3]] as const) {
      const title = catalogTitle(q, page, "Loja Demo");
      expect(title).toBeTruthy();
      expect(typeof title === "string" ? title : title.absolute).not.toBe("");
    }
  });

  it("search and later pages extend the layout template", () => {
    expect(catalogTitle("tênis", 1, "Loja Demo")).toBe("Busca: tênis");
    expect(catalogTitle("", 2, "Loja Demo")).toBe("Página 2");
    expect(catalogTitle("tênis", 2, "Loja Demo")).toBe("Busca: tênis");
  });

  it("describes a store with its own text (one line, ≤ 200 chars) or a generic sentence", () => {
    expect(describeStore("Linha 1\n  Linha 2", "Loja")).toBe("Linha 1 Linha 2");
    expect(describeStore("x".repeat(500), "Loja")).toHaveLength(200);
    for (const empty of [null, undefined, "", "   \n "]) expect(describeStore(empty, "Loja Demo")).toBe("Compre online na Loja Demo.");
  });
});

describe("order status", () => {
  const states = (status: string) => orderTimeline(status).steps.map((step) => step.state);

  it("maps statuses to a timeline", () => {
    expect(states("pending_payment")).toEqual(["done", "current", "todo", "todo"]);
    expect(orderTimeline("pending_payment").steps[1]?.label).toBe("Aguardando pagamento");
    expect(states("paid")).toEqual(["done", "done", "current", "todo"]);
    expect(orderTimeline("paid").steps[1]?.label).toBe("Pagamento confirmado");
    expect(states("in_fulfillment")).toEqual(["done", "done", "current", "todo"]);
    expect(states("completed")).toEqual(["done", "done", "done", "done"]);
    expect(orderTimeline("cancelled").cancelled).toBe(true);
    expect(states("something_new")).toEqual(["done", "current", "todo", "todo"]);
  });

  it("labels shipments and falls back for unknown values", () => {
    expect(shipmentStatusLabel("in_transit")).toBe("Em trânsito");
    expect(shipmentStatusLabel("???")).toBe("Em andamento");
  });

  it("only accepts known notices from the URL", () => {
    expect(parseOrderNotice("sem-pagamento")).toBe("sem-pagamento");
    expect(parseOrderNotice(["erro-pagamento", "x"])).toBe("erro-pagamento");
    expect(parseOrderNotice("<script>")).toBeNull();
    expect(parseOrderNotice(undefined)).toBeNull();
    expect(parseOrderNotice("em-verificacao")).toBe("em-verificacao");
    expect(Object.keys(ORDER_NOTICES)).toHaveLength(4);
  });

  it("shows an unpaid order of a store without a payment gateway as under review, never payable", () => {
    expect(orderTimeline("pending_payment", { onlinePayments: false }).steps[1]?.label).toBe("Em verificação");
    expect(orderTimeline("paid", { onlinePayments: false }).steps[1]?.label).toBe("Pagamento confirmado");
    const offline = paymentSummary({ status: "pending_payment", onlinePayments: false, payment: { status: "pending" } });
    expect(offline).toEqual({ label: "Em verificação", text: "A loja vai entrar em contato com você para combinar o pagamento.", canPay: false });
    expect(paymentSummary({ status: "paid", onlinePayments: false, payment: null })).toMatchObject({ label: "Pago", canPay: false });
  });

  it("keeps the online payment flow when the store has a gateway", () => {
    expect(paymentSummary({ status: "pending_payment", onlinePayments: true, payment: null })).toEqual({ label: "Aguardando pagamento", text: null, canPay: true });
    expect(paymentSummary({ status: "pending_payment", onlinePayments: true, payment: { status: "failed" } })).toMatchObject({ label: "Pagamento não aprovado", canPay: true });
    expect(paymentSummary({ status: "in_fulfillment", onlinePayments: true, payment: { status: "paid" } })).toMatchObject({ label: "Pagamento confirmado", canPay: false });
  });
});
