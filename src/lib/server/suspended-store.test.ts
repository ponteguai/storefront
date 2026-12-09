import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// A suspended tenant is answered by the API exactly like an unknown store (404): the storefront must not tell them apart.
const body = (message: string) => JSON.stringify({ error: { code: "not_found", message } });

beforeEach(() => {
  vi.resetModules();
  process.env.API_URL = "http://api.internal:3001";
  process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
  delete process.env.PLATFORM_DOMAIN;
  delete process.env.DEV_STORE_SLUG;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("suspended") || url.includes("ghost")) return new Response(body(url.includes("suspended") ? "Store suspended" : "Store not found"), { status: 404 });
      return new Response("{}", { status: 500 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("suspended stores look like unknown stores", () => {
  it("the proxy rewrites both to the same not-found page, with the same status and no store information", async () => {
    const { proxy } = await import("@/proxy");
    const get = (slug: string) => proxy(new NextRequest(`http://localhost:3002/${slug}`, { headers: { host: "localhost:3002" } }));
    const [suspended, unknown] = await Promise.all([get("suspended-shop"), get("ghost-shop")]);

    for (const response of [suspended, unknown]) {
      expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/_store-not-found$/);
      expect(response.headers.get("location")).toBeNull();
    }
    expect(suspended.status).toBe(unknown.status);
    const strip = (headers: Headers) => [...headers.entries()].filter(([key]) => key !== "x-middleware-rewrite").sort();
    expect(strip(suspended.headers)).toEqual(strip(unknown.headers));
    expect([...suspended.headers.values()].join(" ")).not.toMatch(/suspend|susp/i);
  });

  it("SSR loaders report the same not_found for an API 404, whatever the message says", async () => {
    const { loadProfile, loadProducts, loadProduct } = await import("@/lib/server/store");
    const id = "11111111-1111-4111-8111-111111111111";
    for (const slug of ["suspended-shop", "ghost-shop"]) {
      expect(await loadProfile(slug), slug).toEqual({ ok: false, reason: "not_found" });
      expect(await loadProducts(slug, "", 1), slug).toEqual({ ok: false, reason: "not_found" });
      expect(await loadProduct(slug, id), slug).toEqual({ ok: false, reason: "not_found" });
    }
  });

  it("the shared 404 page says nothing about why", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: NotFound } = await import("@/app/not-found");
    const html = renderToStaticMarkup(NotFound());
    expect(html).toContain("Loja não encontrada");
    expect(html).not.toMatch(/suspens|bloquead|inadimpl|cancelad/i);
  });
});
