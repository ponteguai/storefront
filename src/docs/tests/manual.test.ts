import fs from "node:fs";
import path from "node:path";
import { compile } from "@mdx-js/mdx";
import { describe, expect, it } from "vitest";
import { checkManualLabels, extractLabels, resolveDashboardRepo } from "../../../scripts/docs/lib/labels.mjs";
import { extractHeadings, loadManual } from "../lib/content";
import { getRehypePlugins, remarkPlugins } from "../lib/mdx-plugins";
import { MANUAL_NAV, manualFlatNav } from "../lib/nav";
import { createSearch } from "../lib/search-core";
import { buildSearchIndex } from "../lib/search-index";
import { docs, repoRoot as root, specs } from "./helpers";

const manual = loadManual();
const slugOf = (doc: (typeof manual)[number]) => doc.slug.join("/");

describe("manual: pages and navigation", () => {
  it("every page has a title and description, and the sidebar lists exactly the pages that exist", () => {
    expect(manualFlatNav().slice().sort()).toEqual(manual.map(slugOf).sort());
    expect(new Set(manualFlatNav()).size).toBe(manualFlatNav().length);
    expect(MANUAL_NAV.every((section) => section.pages.length > 0)).toBe(true);
    for (const doc of manual) {
      expect(doc.title.length, slugOf(doc)).toBeGreaterThanOrEqual(5);
      expect(doc.description.length, slugOf(doc)).toBeGreaterThan(30);
    }
  });

  it("covers the topics a store owner needs", () => {
    expect(manualFlatNav()).toEqual(
      expect.arrayContaining([
        "primeiros-passos",
        "catalogo",
        "loja",
        "aparencia",
        "pagamentos",
        "pedidos",
        "envios",
        "clientes",
        "pedidos-sob-consulta",
        "whatsapp-canais",
        "agentes",
        "conversas",
        "analises",
        "dominios",
        "equipe",
        "assinatura",
        "seguranca",
        "problemas-e-faq",
        "glossario",
        "checklist-de-lancamento",
        "reembolsos",
        "atividade",
        "conta-suspensa",
        "acesso-por-ia",
      ]),
    );
  });

  it("only uses Callout types the component knows", () => {
    const allowed = new Set(["note", "tip", "warning", "danger"]);
    for (const doc of [...manual, ...docs]) {
      for (const match of doc.body.matchAll(/<Callout\s+type="([^"]+)"/g)) {
        expect(allowed.has(match[1]!), `${doc.slug.join("/")}: Callout type "${match[1]}"`).toBe(true);
      }
    }
  });

  it("is written in Brazilian Portuguese", () => {
    for (const doc of manual) {
      const text = ` ${doc.body.replace(/```[\s\S]*?```/g, " ")} `.toLowerCase();
      expect((text.match(/ (de|que|para|você|não) /g) ?? []).length, slugOf(doc)).toBeGreaterThan(8);
      expect((text.match(/ (the|and|with|your) /g) ?? []).length, slugOf(doc)).toBeLessThan(3);
    }
  });
});

describe("manual: every page compiles as MDX", () => {
  it.each(manual.map((doc) => [slugOf(doc), doc] as const))("%s", async (_slug, doc) => {
    const file = await compile(doc.body, { outputFormat: "function-body", remarkPlugins, rehypePlugins: await getRehypePlugins() });
    expect(String(file)).toContain("_jsx");
  });
});

describe("manual: internal links and anchors", () => {
  // `/x/` and `/x` are the same page: Next redirects the trailing-slash form
  const withoutSlash = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
  const manualAnchors = new Map(manual.map((doc) => [`/manual/${slugOf(doc)}`, extractHeadings(doc.body).map((heading) => heading.id)]));
  const docAnchors = new Map(docs.map((doc) => [`/docs/${slugOf(doc)}`, extractHeadings(doc.body).map((heading) => heading.id)]));
  const LEGAL_ROUTES = new Set(["/privacidade", "/termos"]);

  it("resolve to an existing page and heading", () => {
    const broken: string[] = [];
    let links = 0;
    for (const doc of manual) {
      for (const match of doc.body.matchAll(/\]\((\/[^)\s]*)\)/g)) {
        links += 1;
        const [rawPath, hash] = match[1]!.split("#") as [string, string | undefined];
        const pathname = withoutSlash(rawPath);
        const anchors = pathname === "/manual" ? [] : (manualAnchors.get(pathname) ?? docAnchors.get(pathname));
        const known = pathname === "/manual" || pathname === "/docs" || pathname === "/reference/public" || LEGAL_ROUTES.has(pathname) || anchors !== undefined;
        if (!known || (hash && anchors && !anchors.includes(hash))) broken.push(`${slugOf(doc)}: ${match[1]}`);
      }
    }
    expect(links).toBeGreaterThan(80);
    expect(broken).toEqual([]);
  });

  it("each page is linked from at least one other page of the manual", () => {
    const linked = new Set<string>();
    for (const doc of manual) for (const match of doc.body.matchAll(/\]\(\/manual\/([^/)#]+)\/?[)#]/g)) if (match[1] !== slugOf(doc)) linked.add(match[1]!);
    const orphans = manual.map(slugOf).filter((slug) => !linked.has(slug));
    expect(orphans).toEqual([]);
  });
});

describe("manual: UI labels", () => {
  const labels = manual.flatMap((doc) => extractLabels(doc.body).map((entry) => ({ ...entry, page: slugOf(doc) })));

  it("quotes many of the dashboard's labels, in the **«Label»** convention", () => {
    expect(labels.length).toBeGreaterThan(150);
    for (const { label, page } of labels) {
      expect(label.length, `${page}: ${label}`).toBeLessThanOrEqual(80);
      expect(label, `${page}: ${label}`).not.toMatch(/[«»*]/);
    }
  });

  const dashboard = resolveDashboardRepo(process.env, root);
  it.skipIf(!fs.existsSync(path.join(dashboard, "src")))("every label exists in the dashboard sources (same check as pnpm docs:check-labels)", () => {
    const result = checkManualLabels({ manualDir: path.join(root, "content", "manual"), dashboardRoot: dashboard });
    expect(result.missing).toEqual([]);
  });
});

describe("manual: search", () => {
  // Same input as the /search-index.json route: only the public reference is published
  const index = buildSearchIndex(docs, { public: specs.public }, manual);
  const search = createSearch(index);

  it("indexes the manual under its own group, with anchors that exist", () => {
    const entries = index.filter((entry) => entry.group === "Manual do lojista");
    expect(entries.length).toBeGreaterThan(100);
    expect(new Set(index.map((entry) => entry.id)).size).toBe(index.length);
    for (const doc of manual) {
      const anchors = new Set(extractHeadings(doc.body).map((heading) => heading.id));
      for (const entry of entries.filter((candidate) => candidate.url.startsWith(`/manual/${slugOf(doc)}#`))) {
        expect(anchors.has(entry.url.split("#")[1]!), entry.url).toBe(true);
      }
    }
  });

  it("finds Portuguese content with or without accents", () => {
    expect(search("configuração").some((hit) => hit.group === "Manual do lojista")).toBe(true);
    expect(search("configuracao").some((hit) => hit.group === "Manual do lojista")).toBe(true);
    expect(search("rastreio")[0]?.url).toMatch(/^\/manual\//);
    expect(search("taxa sobre faturamento").some((hit) => hit.url.startsWith("/manual/assinatura"))).toBe(true);
    expect(search("devolver ao agente").some((hit) => hit.url.startsWith("/manual/conversas"))).toBe(true);
    expect(search("conversas que viram pedido pago").some((hit) => hit.url.startsWith("/manual/analises"))).toBe(true);
  });
});
