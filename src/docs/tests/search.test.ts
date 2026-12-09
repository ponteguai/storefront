import { describe, expect, it } from "vitest";
import { docHref, extractHeadings } from "../lib/content";
import { createSearch } from "../lib/search-core";
import { buildSearchIndex, toPlainText } from "../lib/search-index";
import { listOperations } from "../lib/specs";
import { docs, specs } from "./helpers";

// Same input as the /search-index.json route: only the public reference is published
const index = buildSearchIndex(docs, { public: specs.public });
const search = createSearch(index);

describe("search index", () => {
  it("has unique ids and valid urls without trailing slashes", () => {
    expect(new Set(index.map((entry) => entry.id)).size).toBe(index.length);
    for (const entry of index) {
      expect(entry.url.startsWith("/")).toBe(true);
      expect(entry.url.split("#")[0], entry.url).not.toMatch(/\/$/);
    }
  });

  it("points guide results at anchors that exist on the page", () => {
    for (const doc of docs) {
      const anchors = new Set(extractHeadings(doc.body).map((heading) => heading.id));
      for (const entry of index.filter((candidate) => candidate.url.split("#")[0] === docHref(doc.slug) && candidate.url.includes("#"))) {
        expect(anchors.has(entry.url.split("#")[1]!), entry.url).toBe(true);
      }
    }
  });

  it("includes every operation of the public spec and none of the dashboard one", () => {
    for (const operation of listOperations(specs.public)) {
      expect(index.some((entry) => entry.url === `/reference/public#op-${operation.operationId}`), operation.operationId).toBe(true);
    }
    expect(index.some((entry) => entry.url.startsWith("/reference/dashboard"))).toBe(false);
  });
});

describe("search", () => {
  it("finds guides by concept and by identifier", () => {
    expect(search("idempotency")[0]?.url).toMatch(/\/docs\/public-api\/(checkout-flow|overview)(#|$)/);
    expect(search("X-Total-Count").some((hit) => hit.url.startsWith("/docs/public-api/overview"))).toBe(true);
    expect(search("retry-after").length).toBeGreaterThan(0);
    expect(search("claude desktop").some((hit) => hit.url.startsWith("/docs/mcp/clients"))).toBe(true);
  });

  it("finds operations by operationId and path", () => {
    expect(search("createPaymentLink").some((hit) => hit.url === "/reference/public#op-createPaymentLink")).toBe(true);
    expect(search("payment-link").some((hit) => hit.group === "API reference")).toBe(true);
  });

  it("returns nothing for tiny or unmatched queries and builds a snippet", () => {
    expect(search("a")).toEqual([]);
    expect(search("zzzzqqqq")).toEqual([]);
    expect(search("rehydrate idempotency")).toEqual([]);
    expect(search("order token")[0]?.snippet.length).toBeGreaterThan(10);
  });
});

describe("toPlainText", () => {
  it("drops markup but keeps code and link text", () => {
    expect(toPlainText("## Hi\n[a link](/x) and `code` <b>bold</b>\n```ts\nconst a = 1;\n```")).toBe("Hi a link and code bold const a = 1;");
  });
});
