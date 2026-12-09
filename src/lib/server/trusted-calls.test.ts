import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "s".repeat(40);
let incoming: Record<string, string> = {};

vi.mock("next/headers", () => ({
  headers: async () => new Headers(incoming),
}));

const calls: { url: string; init: Record<string, unknown> }[] = [];
const profile = { slug: "acme", name: "Acme", description: null, logoUrl: null, primaryColor: null, contactEmail: null, contactPhone: null, customDomain: null, redirectToSlug: null, theme: null };

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  incoming = { "x-forwarded-for": "203.0.113.7", "x-vercel-forwarded-for": "203.0.113.7" };
  process.env.API_URL = "http://api.internal:3001";
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("FRONTEND_TRUST_TOKEN", TOKEN);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request, init: Record<string, unknown> = {}) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.includes("/products")) return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("theme-preview")) return new Response(JSON.stringify({ theme: null }), { status: 200 });
      return new Response(JSON.stringify(profile), { status: 200 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const headersOf = (init: Record<string, unknown>) => init.headers as Record<string, string>;

describe("trusted frontend headers on SSR calls", () => {
  it("search (q) skips the data cache and carries token + the buyer's IP", async () => {
    const { loadProducts } = await import("@/lib/server/store");
    await loadProducts("acme", "tênis", 1);
    const [call] = calls;
    expect(call?.init.cache).toBe("no-store");
    expect(call?.init.next).toBeUndefined();
    expect(headersOf(call?.init ?? {})).toMatchObject({ "x-frontend-token": TOKEN, "x-client-ip": "203.0.113.7" });
  });

  it("cached catalog reads (no q, profile, product) send the constant token only, never an IP, so buyers share one cache entry", async () => {
    const { loadProducts, loadProfile, loadProduct } = await import("@/lib/server/store");
    await loadProducts("acme", "", 2);
    await loadProfile("acme");
    await loadProduct("acme", "11111111-1111-4111-8111-111111111111");
    expect(calls).toHaveLength(3);
    for (const call of calls) {
      expect(headersOf(call.init), call.url).toMatchObject({ "x-frontend-token": TOKEN });
      expect(headersOf(call.init)["x-client-ip"], call.url).toBeUndefined();
      expect(call.init.next).toMatchObject({ revalidate: expect.any(Number) });
      expect(call.init.cache).toBeUndefined();
    }
  });

  it("a search without a trustworthy client address falls back to the token alone", async () => {
    incoming = {};
    const { loadProducts } = await import("@/lib/server/store");
    await loadProducts("acme", "tênis", 1);
    expect(headersOf(calls[0]?.init ?? {})["x-frontend-token"]).toBe(TOKEN);
    expect(headersOf(calls[0]?.init ?? {})["x-client-ip"]).toBeUndefined();
  });

  it("without FRONTEND_TRUST_TOKEN nothing is sent, on cached and dynamic calls alike", async () => {
    vi.stubEnv("FRONTEND_TRUST_TOKEN", "");
    const { loadProducts, loadProfile } = await import("@/lib/server/store");
    expect((await loadProducts("acme", "tênis", 1)).ok).toBe(true);
    await loadProfile("acme");
    for (const call of calls) expect(Object.keys(headersOf(call.init)).filter((key) => key.startsWith("x-")), call.url).toEqual([]);
  });
  it("the design preview lookup (no-store) is per buyer too", async () => {
    incoming = { ...incoming, "x-storefront-preview": "abc.def" };
    const { getPreview } = await import("@/lib/server/store");
    expect((await getPreview("acme"))?.status).toBe("ok");
    expect(headersOf(calls[0]?.init ?? {})).toMatchObject({ "x-frontend-token": TOKEN, "x-client-ip": "203.0.113.7" });
  });
});
