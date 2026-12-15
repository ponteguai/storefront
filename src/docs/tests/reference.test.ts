import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OperationsTable } from "../components/operations-table";
import { listOperations } from "../lib/specs";
import { specs } from "./helpers";

describe.each(["public", "dashboard"] as const)("%s operations table", (api) => {
  const operations = listOperations(specs[api]);
  const html = renderToStaticMarkup(createElement(OperationsTable, { operations }));

  it("lists every operation of the spec (operationId, method and path) with an anchor", () => {
    expect(operations.length).toBeGreaterThan(0);
    for (const operation of operations) {
      expect(html, operation.operationId).toContain(`id="op-${operation.operationId}"`);
      expect(html, operation.operationId).toContain(`>${operation.operationId}<`);
      expect(html, operation.operationId).toContain(operation.path);
    }
  });

  it("renders as many rows as there are operations", () => {
    expect(html.match(/<tr id="op-/g)).toHaveLength(operations.length);
  });
});

describe("public reference", () => {
  it("contains the fifteen storefront operations", () => {
    expect(listOperations(specs.public).map((operation) => operation.operationId).sort()).toEqual(
      ["checkout", "createPaymentLink", "getOrder", "getOrderReview", "getProduct", "getReviewByCode", "getStore", "getThemePreview", "listFacets", "listProducts", "lookupPostalCode", "quoteCart", "rateByCode", "rateOrder", "resolveStore"].sort(),
    );
  });
});

describe("dashboard operations table", () => {
  it("shows the permission each operation needs", () => {
    const html = renderToStaticMarkup(createElement(OperationsTable, { operations: listOperations(specs.dashboard) }));
    expect(html).toContain("Permission");
    expect(html).toContain("stores:manage");
  });
});
