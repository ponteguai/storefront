import { describe, expect, it, vi } from "vitest";
import type { ResolveOutcome, ResolveQuery, StoreResolver } from "./api-resolver";
import { decideRoute, type RouteRequest } from "./routing";
import type { TenancyConfig } from "./hosts";

const prod: TenancyConfig = { platformDomain: "loja.example.com", devStoreSlug: null };
const dev: TenancyConfig = { platformDomain: null, devStoreSlug: null };
const devPinned: TenancyConfig = { platformDomain: null, devStoreSlug: "acme" };

const store = (overrides: Partial<{ slug: string; mode: "path" | "custom_domain"; customDomain: string | null; redirectToSlug: string | null; externalFrontendUrl: string | null }> = {}): ResolveOutcome => ({
  status: "found",
  store: { slug: "acme", name: "Acme", mode: "path", customDomain: null, redirectToSlug: null, externalFrontendUrl: null, ...overrides },
});

const resolver = (outcome: ResolveOutcome) => vi.fn<StoreResolver>(async (_query: ResolveQuery) => outcome);

const req = (host: string, pathname: string, search = ""): RouteRequest => ({ host, pathname, search });

describe("path mode (platform host)", () => {
  it("rewrites /{slug}/... to the internal tree and asks the API with the platform host", async () => {
    const resolve = resolver(store());
    const decision = await decideRoute(req("loja.example.com", "/Acme/produto/abc"), prod, resolve);
    expect(decision).toEqual({ type: "rewrite", slug: "acme", mode: "path", externalPath: "/produto/abc", internalPath: "/s/acme/produto/abc" });
    expect(resolve).toHaveBeenCalledWith({ slug: "acme", host: "loja.example.com" });
  });

  it("maps /{slug} and /{slug}/ to the store root", async () => {
    for (const path of ["/acme", "/acme/"]) {
      const decision = await decideRoute(req("www.loja.example.com", path), prod, resolver(store()));
      expect(decision).toMatchObject({ type: "rewrite", externalPath: "/", internalPath: "/s/acme" });
    }
  });

  it("serves the documentation site at the platform root and under its reserved segments, never a store", async () => {
    const resolve = resolver(store());
    for (const path of ["/", "/docs", "/docs/", "/docs/public-api/overview/", "/manual/pedidos", "/reference/public", "/openapi/public.json", "/search-index.json", "/sitemap.xml", "/icon.svg", "/icon-12djat.svg", "/privacidade", "/termos", "/termos/"]) {
      expect(await decideRoute(req("loja.example.com", path), prod, resolve), path).toEqual({ type: "docs" });
      expect(await decideRoute(req("www.loja.example.com", path), prod, resolve), path).toEqual({ type: "docs" });
    }
    expect(await decideRoute(req("localhost:3002", "/docs/x"), dev, resolve)).toEqual({ type: "docs" });
    expect(await decideRoute(req("localhost:3002", "/privacidade"), dev, resolve)).toEqual({ type: "docs" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("does not serve the documentation or the legal pages on a custom domain or in a pinned development host: those paths belong to the store", async () => {
    const resolve = resolver(store({ mode: "custom_domain" }));
    for (const path of ["/", "/docs", "/manual/x", "/privacidade", "/termos"]) {
      expect(await decideRoute(req("minhaloja.com.br", path), prod, resolve), path).toMatchObject({ type: "rewrite", mode: "custom_domain" });
      expect(await decideRoute(req("localhost:3002", path), devPinned, resolve), path).toMatchObject({ type: "rewrite", mode: "custom_domain" });
    }
  });

  it("has no store at an empty or reserved first segment, and never looks up reserved or malformed ones", async () => {
    const resolve = resolver(store());
    for (const path of ["/admin/x", "/s/acme", "/ab", "//acme", "/_next", "/Docs", "/MANUAL/x"]) {
      expect(await decideRoute(req("loja.example.com", path), prod, resolve), path).toEqual({ type: "not-found" });
    }
    expect(resolve).not.toHaveBeenCalled();
  });

  it("serves the platform's own robots.txt", async () => {
    expect(await decideRoute(req("loja.example.com", "/robots.txt"), prod, resolver(store()))).toEqual({ type: "platform-robots" });
  });

  it("is a 404 for unknown or suspended stores (negative answer)", async () => {
    expect(await decideRoute(req("loja.example.com", "/ghost"), prod, resolver({ status: "not_found" }))).toEqual({ type: "not-found" });
  });

  it("redirects a former slug to the current one, keeping path and query", async () => {
    const resolve = resolver(store({ slug: "novo", redirectToSlug: "novo" }));
    expect(await decideRoute(req("loja.example.com", "/velho/produto/1", "?a=1"), prod, resolve)).toEqual({ type: "redirect", location: "/novo/produto/1?a=1" });
    expect(await decideRoute(req("loja.example.com", "/velho", "?q=x"), prod, resolve)).toEqual({ type: "redirect", location: "/novo?q=x" });
  });

  it("redirects to the canonical custom domain when the store has one", async () => {
    const resolve = resolver(store({ customDomain: "minhaloja.com.br" }));
    expect(await decideRoute(req("loja.example.com", "/acme/carrinho", "?a=1"), prod, resolve)).toEqual({
      type: "redirect",
      location: "https://minhaloja.com.br/carrinho?a=1",
    });
    expect(await decideRoute(req("loja.example.com", "/acme"), prod, resolve)).toEqual({ type: "redirect", location: "https://minhaloja.com.br/" });
  });

  it("goes straight to the canonical domain for a former slug (one hop)", async () => {
    const resolve = resolver(store({ slug: "novo", redirectToSlug: "novo", customDomain: "minhaloja.com.br" }));
    expect(await decideRoute(req("loja.example.com", "/velho/x"), prod, resolve)).toEqual({ type: "redirect", location: "https://minhaloja.com.br/x" });
  });

  it("does not redirect to a custom domain in development (no platform domain)", async () => {
    const resolve = resolver(store({ customDomain: "minhaloja.com.br" }));
    expect(await decideRoute(req("localhost:3002", "/acme/carrinho"), dev, resolve)).toMatchObject({ type: "rewrite", internalPath: "/s/acme/carrinho" });
    expect(resolve).toHaveBeenCalledWith({ slug: "acme" });
  });

  it("still serves the page when the lookup fails (the page itself handles API trouble)", async () => {
    const decision = await decideRoute(req("loja.example.com", "/acme"), prod, resolver({ status: "error", retryAfterSeconds: null }));
    expect(decision).toMatchObject({ type: "rewrite", mode: "path" });
  });
});

describe("store with an external frontend", () => {
  const external = "https://loja.exemplo.com.br/";
  const withFrontend = (overrides: Parameters<typeof store>[0] = {}) => store({ externalFrontendUrl: external, ...overrides });

  it("serves nothing of the store on the platform host: catalog, cart, checkout and order tracking all get the notice", async () => {
    for (const path of ["/acme", "/acme/", "/acme/produto/abc", "/acme/carrinho", "/acme/checkout", "/acme/pedido/token123"]) {
      expect(await decideRoute(req("loja.example.com", path), prod, resolver(withFrontend())), path).toEqual({ type: "external-frontend", url: external });
    }
  });

  it("shows the notice for a former slug too, instead of redirecting", async () => {
    const decision = await decideRoute(req("loja.example.com", "/antiga/carrinho"), prod, resolver(withFrontend({ slug: "nova", redirectToSlug: "nova" })));
    expect(decision).toEqual({ type: "external-frontend", url: external });
  });

  it("publishes no robots.txt or sitemap for it", async () => {
    for (const path of ["/acme/robots.txt", "/acme/sitemap.xml"]) {
      expect(await decideRoute(req("loja.example.com", path), prod, resolver(withFrontend())), path).toEqual({ type: "not-found" });
    }
  });

  it("does not serve it on a custom domain", async () => {
    expect(await decideRoute(req("minhaloja.com.br", "/"), prod, resolver(withFrontend({ mode: "custom_domain" })))).toEqual({ type: "not-found" });
  });

  it("shows the notice for a design preview too", async () => {
    expect(await decideRoute(req("loja.example.com", "/acme", "?preview=abc.def"), prod, resolver(withFrontend()))).toEqual({ type: "external-frontend", url: external });
  });

  it("is the same in a pinned development host", async () => {
    expect(await decideRoute(req("localhost:3002", "/carrinho"), devPinned, resolver(withFrontend({ mode: "custom_domain" })))).toEqual({ type: "external-frontend", url: external });
  });

  it("keeps serving stores without one, with or without a custom domain", async () => {
    expect(await decideRoute(req("loja.example.com", "/acme/carrinho"), prod, resolver(store()))).toMatchObject({ type: "rewrite", mode: "path" });
    expect(await decideRoute(req("minhaloja.com.br", "/carrinho"), prod, resolver(store({ mode: "custom_domain", customDomain: "minhaloja.com.br" })))).toMatchObject({ type: "rewrite", mode: "custom_domain" });
  });
});

describe("platform subdomains (removed)", () => {
  it("are an unknown host: 404 identical to a missing slug, and never looked up", async () => {
    const resolve = resolver(store());
    const missingSlug = await decideRoute(req("loja.example.com", "/ghost"), prod, resolver({ status: "not_found" }));
    for (const host of ["acme.loja.example.com", "Velho.Loja.Example.com:443", "a.b.loja.example.com", "ghost.loja.example.com"]) {
      for (const path of ["/", "/produto/1", "/acme", "/robots.txt", "/sitemap.xml"]) {
        expect(await decideRoute(req(host, path), prod, resolve), `${host}${path}`).toEqual(missingSlug);
      }
    }
    expect(missingSlug).toEqual({ type: "not-found" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("do not exist in development either", async () => {
    const resolve = resolver(store());
    expect(await decideRoute(req("acme.localhost:3002", "/"), dev, resolve)).toEqual({ type: "not-found" });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("do not affect www, which stays in path mode", async () => {
    const resolve = resolver(store());
    expect(await decideRoute(req("www.loja.example.com", "/acme/carrinho"), prod, resolve)).toMatchObject({ type: "rewrite", mode: "path", internalPath: "/s/acme/carrinho" });
    expect(resolve).toHaveBeenCalledWith({ slug: "acme", host: "loja.example.com" });
  });
});

describe("custom domain mode", () => {
  it("resolves the host and rewrites to the store it belongs to", async () => {
    const resolve = resolver(store({ slug: "acme", mode: "custom_domain", customDomain: "minhaloja.com.br" }));
    const decision = await decideRoute(req("MinhaLoja.com.br:443", "/produto/1"), prod, resolve);
    expect(decision).toEqual({ type: "rewrite", slug: "acme", mode: "custom_domain", externalPath: "/produto/1", internalPath: "/s/acme/produto/1" });
    expect(resolve).toHaveBeenCalledWith({ host: "minhaloja.com.br" });
  });

  it("404s for hosts that belong to no active store", async () => {
    expect(await decideRoute(req("desconhecida.com.br", "/"), prod, resolver({ status: "not_found" }))).toEqual({ type: "not-found" });
  });

  it("answers 503-style 'unavailable' when the API cannot say, instead of guessing", async () => {
    expect(await decideRoute(req("minhaloja.com.br", "/"), prod, resolver({ status: "error", retryAfterSeconds: 20 }))).toEqual({ type: "unavailable", retryAfterSeconds: 20 });
    expect(await decideRoute(req("minhaloja.com.br", "/"), prod, resolver({ status: "error", retryAfterSeconds: null }))).toEqual({ type: "unavailable", retryAfterSeconds: 5 });
  });

  it("does not leak internal URLs: /s/... on a store host stays inside that store's tree", async () => {
    const decision = await decideRoute(req("minhaloja.com.br", "/s/outra"), prod, resolver(store()));
    expect(decision).toMatchObject({ type: "rewrite", slug: "acme", internalPath: "/s/acme/s/outra" });
  });
});

describe("development", () => {
  it("pins DEV_STORE_SLUG on localhost (no slug in URLs, no canonical redirects)", async () => {
    const resolve = resolver(store({ customDomain: "minhaloja.com.br" }));
    const decision = await decideRoute(req("localhost:3002", "/carrinho"), devPinned, resolve);
    expect(decision).toEqual({ type: "rewrite", slug: "acme", mode: "custom_domain", externalPath: "/carrinho", internalPath: "/s/acme/carrinho" });
    expect(resolve).toHaveBeenCalledWith({ slug: "acme" });
  });

  it("serves the documentation at / when nothing is pinned (there is no store at the bare host)", async () => {
    expect(await decideRoute(req("localhost:3002", "/"), dev, resolver(store()))).toEqual({ type: "docs" });
  });
});

describe("invalid hosts", () => {
  it("are a 404 without any lookup", async () => {
    const resolve = resolver(store());
    for (const host of ["", "bad host", "localhost", "127.0.0.1"]) {
      expect(await decideRoute(req(host, "/acme"), prod, resolve)).toEqual({ type: "not-found" });
    }
    expect(await decideRoute({ host: null, pathname: "/", search: "" }, prod, resolve)).toEqual({ type: "not-found" });
    expect(resolve).not.toHaveBeenCalled();
  });
});
