import fs from "node:fs";
import path from "node:path";
import { compile } from "@mdx-js/mdx";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { extractHeadings, loadManual } from "../lib/content";
import { resolveApiRepo } from "../../../scripts/docs/lib/specs.mjs";
import { getRehypePlugins, remarkPlugins } from "../lib/mdx-plugins";
import { NAV, flatNav } from "../lib/nav";
import { checkApiPaths, extractApiPaths, extractFences, normalizeSamplePath } from "../lib/samples";
import { findOperation } from "../lib/specs";
import { docs, repoRoot as root, schemaValidator, specs } from "./helpers";

const slugOf = (doc: (typeof docs)[number]) => doc.slug.join("/");

describe("pages and navigation", () => {
  it("every page has a title and a description, and the sidebar lists exactly the pages that exist", () => {
    const existing = docs.map(slugOf).sort();
    expect(flatNav().slice().sort()).toEqual(existing);
    expect(new Set(flatNav()).size).toBe(flatNav().length);
    expect(NAV.every((section) => section.pages.length > 0)).toBe(true);
    for (const doc of docs) {
      expect(doc.title.length, slugOf(doc)).toBeGreaterThanOrEqual(3);
      expect(doc.description.length, slugOf(doc)).toBeGreaterThan(20);
    }
  });

  it("covers the required topics", () => {
    const required = [
      "getting-started",
      "concepts",
      "public-api/overview",
      "public-api/errors",
      "public-api/checkout-flow",
      "public-api/order-tracking",
      "storefront/building",
      "storefront/themes",
      "storefront/custom-domains",
      "mcp/overview",
      "mcp/authenticated",
      "mcp/clients",
      "mcp/prompts",
      "custom-frontend",
      "emails",
      "security",
      "faq",
    ];
    expect(flatNav()).toEqual(expect.arrayContaining(required));
  });
});

describe("every page compiles as MDX", () => {
  it.each(docs.map((doc) => [slugOf(doc), doc] as const))("%s", async (_slug, doc) => {
    const file = await compile(doc.body, { outputFormat: "function-body", remarkPlugins, rehypePlugins: await getRehypePlugins() });
    expect(String(file)).toContain("_jsx");
  });

  it("turns mermaid fences into diagram elements and keeps their source", async () => {
    const file = await compile("```mermaid\nflowchart LR\n  a --> b\n```\n", { outputFormat: "function-body", rehypePlugins: await getRehypePlugins() });
    expect(String(file)).toContain("data-mermaid");
    expect(String(file)).toContain("flowchart LR");
  });

  it("has a diagram on the pages that promise one", () => {
    for (const slug of ["public-api/checkout-flow", "storefront/custom-domains", "custom-frontend"]) {
      const doc = docs.find((candidate) => slugOf(candidate) === slug)!;
      expect(extractFences(doc.body).some((fence) => fence.lang === "mermaid"), slug).toBe(true);
    }
  });
});

describe("API paths written in the guides exist in the specs", () => {
  it("normalizes placeholder styles", () => {
    expect(normalizeSamplePath("/v1/public/stores/${SLUG}/products")).toBe("/v1/public/stores/x/products");
    expect(normalizeSamplePath("/v1/public/orders/$TOKEN/payment-link")).toBe("/v1/public/orders/x/payment-link");
    expect(normalizeSamplePath("/v1/public/stores/:slug/quote")).toBe("/v1/public/stores/x/quote");
    expect(normalizeSamplePath("/v1/public/stores/<slug>.")).toBe("/v1/public/stores/x");
  });

  it("catches an invented endpoint or a wrong method", () => {
    const text = "GET /v1/public/stores/{slug}/reviews\nPOST /v1/public/resolve\nGET /v1/public/resolve";
    const problems = checkApiPaths(extractApiPaths(text), specs);
    expect(problems.map((problem) => problem.raw)).toEqual(["/v1/public/stores/{slug}/reviews", "/v1/public/resolve"]);
  });

  it("every /v1 path in every page matches a path (and the method, when written) of the public or dashboard spec", () => {
    let seen = 0;
    for (const doc of docs) {
      const uses = extractApiPaths(doc.body);
      seen += uses.length;
      expect(checkApiPaths(uses, specs), slugOf(doc)).toEqual([]);
    }
    expect(seen).toBeGreaterThan(30);
  });

  it("every public operation is described by at least one guide", () => {
    const text = docs.map((doc) => doc.body).join("\n");
    const missing = Object.values(specs.public.paths)
      .flatMap((item) => Object.values(item) as { operationId: string }[])
      .map((operation) => operation.operationId)
      .filter((id) => !text.includes(id));
    expect(missing).toEqual([]);
  });

  it("<Endpoint> components and reference links name operations that exist", () => {
    for (const doc of docs) {
      for (const match of doc.body.matchAll(/<Endpoint id="(\w+)"(?: api="(\w+)")?/g)) {
        const api = (match[2] ?? "public") as "public" | "dashboard";
        expect(findOperation(specs[api], match[1]!), `${slugOf(doc)}: ${match[1]}`).toBeDefined();
      }
      for (const match of doc.body.matchAll(/\/reference\/(public|dashboard)\/?#op-(\w+)/g)) {
        expect(findOperation(specs[match[1] as "public" | "dashboard"], match[2]!), `${slugOf(doc)}: ${match[2]}`).toBeDefined();
      }
    }
  });
});

describe("JSON samples validate against the OpenAPI schemas", () => {
  const validate = schemaValidator("public");
  const validateDashboard = schemaValidator("dashboard");
  const samples = docs.flatMap((doc) =>
    extractFences(doc.body)
      .filter((fence) => fence.lang === "json" && /schema=\S+/.test(fence.meta))
      .map((fence) => ({ doc: slugOf(doc), schema: /schema=(\S+)/.exec(fence.meta)![1]!, fence })),
  );

  it("has samples for the main request and response bodies", () => {
    const names = new Set(samples.map((sample) => sample.schema));
    for (const name of ["StoreProfile", "Product[]", "QuoteRequest", "Quote", "CheckoutRequest", "CheckoutResult", "PublicOrder", "StoreTheme", "Error", "Storefront", "PaymentLinkRequest"]) {
      expect(names.has(name), name).toBe(true);
    }
  });

  it.each(samples.map((sample) => [`${sample.doc}:${sample.fence.line} ${sample.schema}`, sample] as const))("%s", (_name, sample) => {
    const dashboard = sample.schema.startsWith("dashboard:");
    const validator = dashboard ? validateDashboard : validate;
    expect(validator(dashboard ? sample.schema.slice("dashboard:".length) : sample.schema, JSON.parse(sample.fence.code))).toEqual([]);
  });

  it("rejects a sample that drifts from the contract", () => {
    expect(validate("Quote", { lines: [], totalCents: "17800", currency: "BRL" }).length).toBeGreaterThan(0);
    expect(validate("CartItem", { productId: "0b9f6c8e-5d2a-4c1e-9a77-3f1d2c4b5a60", quantity: 1, price: 1 }).length).toBeGreaterThan(0);
  });
});

describe("internal links", () => {
  // `/x/` and `/x` are the same page: Next redirects the trailing-slash form
  const withoutSlash = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
  const known = new Map<string, string[]>([
    ...docs.map((doc) => [`/docs/${slugOf(doc)}`, extractHeadings(doc.body).map((heading) => heading.id)] as [string, string[]]),
    ...loadManual().map((doc) => [`/manual/${slugOf(doc)}`, extractHeadings(doc.body).map((heading) => heading.id)] as [string, string[]]),
  ]);
  const staticRoutes = new Set(["/", "/docs", "/manual", "/reference/public", "/privacidade", "/termos"]);

  it("resolve to a page, an anchor that exists, or a known route", () => {
    const broken: string[] = [];
    for (const doc of docs) {
      for (const match of doc.body.matchAll(/\]\((\/[^)\s]*)\)/g)) {
        const [rawPath, hash] = match[1]!.split("#") as [string, string | undefined];
        const pathname = withoutSlash(rawPath);
        if (pathname === "/openapi/public.json") continue;
        if (pathname.startsWith("/reference/")) {
          if (!staticRoutes.has(pathname)) broken.push(`${slugOf(doc)}: ${match[1]}`);
          continue;
        }
        if (staticRoutes.has(pathname) && !hash) continue;
        const anchors = known.get(pathname);
        if (!anchors || (hash && !anchors.includes(hash))) broken.push(`${slugOf(doc)}: ${match[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });
});

describe("TypeScript samples that are complete files (fences with a title) type-check against the typed client", () => {
  const samples = docs.flatMap((doc) =>
    extractFences(doc.body)
      .filter((fence) => fence.lang === "ts" && /title="[^"]+\.ts"/.test(fence.meta))
      .map((fence) => ({ doc: slugOf(doc), name: /title="([^"]+)"/.exec(fence.meta)![1]!, code: fence.code })),
  );

  it("finds the samples", () => {
    expect(samples.map((sample) => sample.name)).toEqual(expect.arrayContaining(["retry.ts", "place-order.ts", "order-page.ts", "apply-theme.ts"]));
  });

  it("have no compiler errors", () => {
    const snippets = path.join(root, "content", "snippets");
    const virtual = new Map(samples.map((sample, index) => [path.join(snippets, `__sample${index}_${sample.name}`), sample.code]));
    const options: ts.CompilerOptions = {
      strict: true,
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      lib: ["lib.dom.d.ts", "lib.dom.iterable.d.ts", "lib.esnext.d.ts"],
      skipLibCheck: true,
      types: [],
    };
    const host = ts.createCompilerHost(options);
    const { fileExists, readFile, getSourceFile } = host;
    host.fileExists = (file) => virtual.has(path.normalize(file)) || fileExists(file);
    host.readFile = (file) => virtual.get(path.normalize(file)) ?? readFile(file);
    host.getSourceFile = (file, languageVersion, ...rest) => {
      const code = virtual.get(path.normalize(file));
      return code === undefined ? getSourceFile(file, languageVersion, ...rest) : ts.createSourceFile(file, code, languageVersion, true);
    };
    const program = ts.createProgram([...virtual.keys()], options, host);
    const messages = ts
      .getPreEmitDiagnostics(program)
      .filter((diagnostic) => diagnostic.file && virtual.has(path.normalize(diagnostic.file.fileName)))
      .map((diagnostic) => `${path.basename(diagnostic.file!.fileName)}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`);
    expect(messages).toEqual([]);
  });
});

describe("content/snippets are the files the guides show", () => {
  it("<CodeFile> references exist", () => {
    for (const doc of docs) {
      for (const match of doc.body.matchAll(/<CodeFile file="([^"]+)"/g)) {
        expect(fs.existsSync(path.join(root, "content", "snippets", match[1]!)), `${slugOf(doc)}: ${match[1]}`).toBe(true);
      }
    }
  });
});

describe("authenticated MCP guide", () => {
  const page = docs.find((doc) => slugOf(doc) === "mcp/authenticated")!;
  const cells = (line: string) => line.trim().slice(1, -1).split("|").map((cell) => cell.trim());
  const hintLetters = (text: string) => text.replace(/[*\s]/g, "").split("").sort().join("");
  const catalogue = new Map(
    page.body
      .split("\n")
      .filter((line) => line.startsWith("| `"))
      .map(cells)
      .filter((row) => row.length === 5 && /^(read|write)$/.test(row[3]!))
      .map((row) => [row[0]!.replaceAll("`", ""), { permission: row[2]!.startsWith("none") ? "none" : row[2]!.replaceAll("`", ""), mode: row[3]!, hints: hintLetters(row[4]!) }] as const),
  );

  it("lists the 28 tools, and the read-only ones are exactly those hinted R", () => {
    expect(catalogue.size).toBe(28);
    for (const [name, tool] of catalogue) expect(tool.mode === "read", name).toBe(tool.hints.includes("R"));
  });

  it("uses the same tool names, permissions and hints as the API's README (when the API repository is present)", () => {
    const readme = path.join(resolveApiRepo(process.env, root), "README.md");
    if (!fs.existsSync(readme)) return;
    const lines = fs.readFileSync(readme, "utf8").split(/\r?\n/);
    const start = lines.findIndex((line) => line.startsWith("| Tool | Permission | Hints |"));
    if (start === -1) return;
    const expected = new Map<string, { permission: string; hints: string }>();
    for (const line of lines.slice(start + 2)) {
      if (!line.startsWith("| `")) break;
      const [names, permission, hints] = cells(line);
      for (const name of names!.match(/`(\w+)`/g)!.map((token) => token.replaceAll("`", ""))) {
        expected.set(name, { permission: permission!.startsWith("none") ? "none" : permission!.replaceAll("`", ""), hints: hintLetters(hints ?? "") });
      }
    }
    expect([...catalogue.keys()].sort()).toEqual([...expected.keys()].sort());
    for (const [name, tool] of catalogue) expect({ permission: tool.permission, hints: tool.hints }, name).toEqual(expected.get(name));
  });

  it("documents the ai-access operations of the dashboard spec and the mcp actor type", () => {
    expect(findOperation(specs.dashboard, "getAiAccess")).toBeDefined();
    expect(findOperation(specs.dashboard, "setAiAccess")).toBeDefined();
    const auditLog = specs.dashboard.components?.schemas?.AuditLog as { properties: { actorType: { enum: string[] } } };
    expect(auditLog.properties.actorType.enum).toContain("mcp");
  });
});
