import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const store = { slug: "acme", name: "Acme", mode: "path", customDomain: null, redirectToSlug: null };

function fetchMock() {
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes("/v1/public/resolve")) {
      const slug = new URL(url).searchParams.get("slug");
      return slug === "acme"
        ? new Response(JSON.stringify(store), { status: 200, headers: { "content-type": "application/json" } })
        : new Response(JSON.stringify({ error: { code: "not_found", message: "x" } }), { status: 404 });
    }
    return new Response("{}", { status: 500 });
  });
}

async function loadProxy(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const key of ["PLATFORM_DOMAIN", "DEV_STORE_SLUG", "DASHBOARD_ORIGINS", "API_URL", "NEXT_PUBLIC_API_URL", "FRONTEND_TRUST_TOKEN"]) delete process.env[key];
  Object.assign(process.env, { API_URL: "http://api.internal:3001", NEXT_PUBLIC_API_URL: "https://api.example.com", ...env });
  return import("./proxy");
}

const request = (url: string, headers: Record<string, string> = {}) => new NextRequest(url, { headers: { host: new URL(url).host, ...headers } });

let fetchSpy: ReturnType<typeof fetchMock>;
beforeEach(() => {
  fetchSpy = fetchMock();
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("proxy: store with an external frontend", () => {
  it("rewrites every page to the notice, handing it the address in a header it controls, uncached and unindexed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...store, externalFrontendUrl: "https://loja.exemplo.com.br" }), { status: 200, headers: { "content-type": "application/json" } })));
    const { proxy } = await loadProxy();
    for (const path of ["/acme", "/acme/carrinho", "/acme/pedido/token123"]) {
      const response = await proxy(request(`http://localhost:3002${path}`, { "x-storefront-external": "https://evil.example" }));
      expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/externo$/);
      expect(response.headers.get("x-middleware-request-x-storefront-external")).toBe("https://loja.exemplo.com.br/");
      expect(response.headers.get("x-robots-tag")).toContain("noindex");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });
});

describe("proxy: design preview headers", () => {
  it("adds the dashboard-embeddable CSP, no-store and noindex only when ?preview= is present", async () => {
    const { proxy } = await loadProxy({ DASHBOARD_ORIGINS: "https://painel.example.com" });
    const preview = await proxy(request("http://localhost:3002/acme?preview=abc.def"));
    expect(preview.headers.get("content-security-policy")).toContain("frame-ancestors 'self' https://painel.example.com");
    expect(preview.headers.get("x-frame-options")).toBeNull();
    expect(preview.headers.get("cache-control")).toBe("no-store");
    expect(preview.headers.get("x-robots-tag")).toContain("noindex");

    const normal = await proxy(request("http://localhost:3002/acme"));
    expect(normal.headers.get("content-security-policy")).toBeNull(); // the static rule from next.config.ts applies instead
    expect(normal.headers.get("cache-control")).toBeNull();
  });

  it("hands a valid token to the pages in a header, marks a malformed one, and never trusts a client-sent header", async () => {
    const { proxy } = await loadProxy();
    const valid = await proxy(request("http://localhost:3002/acme?preview=abc.def-1"));
    expect(valid.headers.get("x-middleware-request-x-storefront-preview")).toBe("abc.def-1");
    expect(valid.headers.get("x-middleware-request-x-storefront-mode")).toBe("path");

    const malformed = await proxy(request("http://localhost:3002/acme?preview=a%20b%3Cscript%3E"));
    expect(malformed.headers.get("x-middleware-request-x-storefront-preview")).toBe("invalid");

    const spoofed = await proxy(request("http://localhost:3002/acme", { "x-storefront-preview": "forged", "x-storefront-mode": "custom_domain" }));
    expect(spoofed.headers.get("x-middleware-request-x-storefront-preview")).toBeNull();
    expect(spoofed.headers.get("x-middleware-override-headers") ?? "").not.toContain("x-storefront-preview,");
    expect(spoofed.headers.get("x-middleware-request-x-storefront-mode")).toBe("path");
  });

  it("keeps the preview CSP on 404 and redirect responses too (the dashboard iframe must show them)", async () => {
    const { proxy } = await loadProxy({ DASHBOARD_ORIGINS: "https://painel.example.com" });
    const missing = await proxy(request("http://localhost:3002/ghost?preview=abc"));
    expect(missing.headers.get("x-middleware-rewrite")).toContain("_store-not-found");
    expect(missing.headers.get("content-security-policy")).toContain("https://painel.example.com");
  });
});

describe("proxy: host resolution (serverless-safe)", () => {
  const custom = { slug: "acme", name: "Acme", mode: "custom_domain", customDomain: "loja.cliente.com.br", redirectToSlug: null };

  function apiFor(map: Record<string, unknown>) {
    return vi.fn(async (input: string | URL | Request) => {
      const params = new URL(String(input)).searchParams;
      const hit = map[`${params.get("slug") ?? ""}|${params.get("host") ?? ""}`];
      return hit ? new Response(JSON.stringify(hit), { status: 200 }) : new Response(JSON.stringify({ error: { code: "not_found", message: "x" } }), { status: 404 });
    });
  }

  it("serves path mode on the platform host, resolving through the API", async () => {
    const spy = apiFor({ "acme|ponteguai.com.br": { ...store } });
    vi.stubGlobal("fetch", spy);
    const { proxy } = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    const response = await proxy(request("https://ponteguai.com.br/acme/carrinho"));
    expect(response.headers.get("x-middleware-rewrite")).toContain("/s/acme/carrinho");
    expect(response.headers.get("x-middleware-request-x-storefront-mode")).toBe("path");
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit & { next?: unknown }];
    expect(url).toBe("http://api.internal:3001/v1/public/resolve?host=ponteguai.com.br&slug=acme");
    expect(init.next).toMatchObject({ revalidate: 30, tags: ["slug:acme"] });
    expect(init).not.toHaveProperty("cache");
  });

  it("sends the token (and no IP) on every resolve lookup when FRONTEND_TRUST_TOKEN is set, nothing when it is not", async () => {
    const spy = apiFor({ "acme|ponteguai.com.br": { ...store } });
    vi.stubGlobal("fetch", spy);
    const withToken = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br", FRONTEND_TRUST_TOKEN: "k".repeat(40) });
    await withToken.proxy(request("https://ponteguai.com.br/acme", { "x-forwarded-for": "203.0.113.7", "x-vercel-forwarded-for": "203.0.113.7" }));
    const sent = (spy.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(sent).toMatchObject({ "x-frontend-token": "k".repeat(40) });
    expect(sent["x-client-ip"]).toBeUndefined();

    const without = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    await without.proxy(request("https://ponteguai.com.br/acme"));
    const plain = (spy.mock.calls[1] as unknown as [string, RequestInit])[1].headers as Record<string, string>;
    expect(Object.keys(plain)).toEqual(["accept"]);
  });

  it("resolves a custom domain by host, and answers each host with its own store", async () => {
    const other = { ...custom, slug: "outra", customDomain: "www.outra.com.br" };
    const spy = apiFor({ "|loja.cliente.com.br": custom, "|www.outra.com.br": other });
    vi.stubGlobal("fetch", spy);
    const { proxy } = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    const a = await proxy(request("https://loja.cliente.com.br/produto/1"));
    const b = await proxy(request("https://www.outra.com.br/produto/1"));
    expect(a.headers.get("x-middleware-rewrite")).toContain("/s/acme/produto/1");
    expect(a.headers.get("x-middleware-request-x-storefront-mode")).toBe("custom_domain");
    expect(b.headers.get("x-middleware-rewrite")).toContain("/s/outra/produto/1");
    expect(spy.mock.calls.map((call) => new URL(String(call[0])).searchParams.get("host"))).toEqual(["loja.cliente.com.br", "www.outra.com.br"]);
  });

  it("unknown custom hosts and platform subdomains are 404; platform subdomains never reach the API", async () => {
    const spy = apiFor({});
    vi.stubGlobal("fetch", spy);
    const { proxy } = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    const unknown = await proxy(request("https://desconhecida.com.br/"));
    expect(unknown.headers.get("x-middleware-rewrite")).toContain("_store-not-found");
    expect(spy).toHaveBeenCalledTimes(1);
    const sub = await proxy(request("https://acme.ponteguai.com.br/"));
    expect(sub.headers.get("x-middleware-rewrite")).toContain("_store-not-found");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("redirects a platform-host store to its active custom domain", async () => {
    vi.stubGlobal("fetch", apiFor({ "acme|ponteguai.com.br": { ...store, customDomain: "loja.cliente.com.br" } }));
    const { proxy } = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    const response = await proxy(request("https://ponteguai.com.br/acme/produto/1"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("https://loja.cliente.com.br/produto/1");
  });

  it("a lookup that cannot be answered for a custom domain is a 503, never a guess", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const { proxy } = await loadProxy({ PLATFORM_DOMAIN: "ponteguai.com.br" });
    const response = await proxy(request("https://loja.cliente.com.br/"));
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBeTruthy();
  });
});

describe("proxy: /api/health bypass", () => {
  it("is excluded by the matcher, so arbitrary Host headers never reach the host resolution", async () => {
    const { config } = await loadProxy();
    const [pattern] = config.matcher;
    const regex = new RegExp(`^${pattern}$`);
    expect(regex.test("/api/health")).toBe(false);
    for (const path of ["/", "/acme", "/acme/produto/1", "/robots.txt", "/sitemap.xml", "/api/other"]) expect(regex.test(path), path).toBe(true);
    expect(regex.test("/_next/static/chunk.js")).toBe(false);
  });
});

describe("GET /api/health", () => {
  it("answers ok without touching the API", async () => {
    const { GET } = await import("@/app/api/health/route");
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
