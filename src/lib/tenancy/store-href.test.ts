import { describe, expect, it } from "vitest";
import { storeHref } from "./store-href";

describe("storeHref", () => {
  const path = { slug: "acme", mode: "path" as const };
  const custom = { slug: "acme", mode: "custom_domain" as const };

  it("prefixes the slug only in path mode", () => {
    expect(storeHref(path, "/carrinho")).toBe("/acme/carrinho");
    expect(storeHref(custom, "/carrinho")).toBe("/carrinho");
  });

  it("handles the root, with or without query", () => {
    expect(storeHref(path)).toBe("/acme");
    expect(storeHref(path, "/")).toBe("/acme");
    expect(storeHref(path, "/?q=tenis&pagina=2")).toBe("/acme?q=tenis&pagina=2");
    expect(storeHref(custom, "/?q=x")).toBe("/?q=x");
  });

  it("normalizes missing and repeated leading slashes (no protocol-relative links)", () => {
    expect(storeHref(path, "pedido/abc")).toBe("/acme/pedido/abc");
    expect(storeHref(custom, "//evil.example.com/x")).toBe("/evil.example.com/x");
    expect(storeHref(path, "//evil.example.com")).toBe("/acme/evil.example.com");
  });

  it("never exposes the internal /s/ tree", () => {
    for (const ctx of [path, custom]) expect(storeHref(ctx, "/produto/1")).not.toMatch(/^\/s\//);
  });
});
