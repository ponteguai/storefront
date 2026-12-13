import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, classifyHost, normalizePlatformDomain, parseHost, parseSlug, readTenancyConfig, type TenancyConfig } from "./hosts";

const prod: TenancyConfig = { platformDomain: "loja.example.com", devStoreSlug: null };
const dev: TenancyConfig = { platformDomain: null, devStoreSlug: null };
const devPinned: TenancyConfig = { platformDomain: null, devStoreSlug: "acme" };

describe("parseSlug", () => {
  it("reserves every slug the API reserves (keep in sync with the API's RESERVED_SLUGS)", () => {
    const apiList = [
      "about", "account", "admin", "api", "app", "assets", "auth", "billing", "blog", "cart", "cdn", "checkout", "dashboard",
      "docs", "health", "help", "internal", "login", "logout", "mail", "manual", "mcp", "metrics", "oauth", "openapi", "pricing", "privacidade", "privacy",
      "public", "reference", "register", "settings", "signup", "static", "status", "support", "termos", "terms", "webhook", "webhooks", "www", "_next",
    ];
    for (const slug of apiList) {
      expect(RESERVED_SLUGS.has(slug), slug).toBe(true);
      expect(parseSlug(slug), slug).toBeNull();
    }
  });

  it("accepts API-valid slugs, lowercased and trimmed", () => {
    expect(parseSlug(" Acme-Shop ")).toBe("acme-shop");
    expect(parseSlug("loja123")).toBe("loja123");
  });

  it.each(["ab", "-abc", "abc-", "a--b", "admin", "www", "_next", "a b c", "ação", "x".repeat(41), "", null, undefined])(
    "rejects %j",
    (value) => {
      expect(parseSlug(value as string | null | undefined)).toBeNull();
    },
  );
});

describe("parseHost", () => {
  it("normalizes case, port and trailing dot", () => {
    expect(parseHost("Loja.Example.COM:8443")).toEqual({ hostname: "loja.example.com", port: "8443", isIp: false });
    expect(parseHost("loja.example.com.")).toEqual({ hostname: "loja.example.com", port: null, isIp: false });
  });

  it("understands IP literals", () => {
    expect(parseHost("127.0.0.1:3002")).toEqual({ hostname: "127.0.0.1", port: "3002", isIp: true });
    expect(parseHost("[::1]:3002")).toEqual({ hostname: "[::1]", port: "3002", isIp: true });
  });

  it.each(["", "   ", "exa mple.com", "a..com", "-a.com", "a-.com", "host:abc", "host:123456", "a.com/path", "user@a.com", "[::1", "[abc]:1", "999.1.1.1", "a_b.com", "x".repeat(300)])(
    "rejects malformed %j",
    (value) => {
      expect(parseHost(value)).toBeNull();
    },
  );

  it("rejects missing hosts", () => {
    expect(parseHost(null)).toBeNull();
    expect(parseHost(undefined)).toBeNull();
  });
});

describe("normalizePlatformDomain / readTenancyConfig", () => {
  it("accepts a bare domain, a URL or noise around it", () => {
    expect(normalizePlatformDomain("Loja.Example.com")).toBe("loja.example.com");
    expect(normalizePlatformDomain("https://loja.example.com:8443/x")).toBe("loja.example.com");
    expect(normalizePlatformDomain("")).toBeNull();
    expect(normalizePlatformDomain("   ")).toBeNull();
    expect(normalizePlatformDomain(undefined)).toBeNull();
  });

  it("reads PLATFORM_DOMAIN and DEV_STORE_SLUG, ignoring invalid slugs", () => {
    expect(readTenancyConfig({ PLATFORM_DOMAIN: "loja.example.com", DEV_STORE_SLUG: "Acme" })).toEqual({ platformDomain: "loja.example.com", devStoreSlug: "acme" });
    expect(readTenancyConfig({ DEV_STORE_SLUG: "admin" })).toEqual({ platformDomain: null, devStoreSlug: null });
  });
});

describe("classifyHost with a platform domain", () => {
  it("treats the platform host and www as path mode", () => {
    expect(classifyHost("loja.example.com", prod)).toEqual({ kind: "platform" });
    expect(classifyHost("WWW.Loja.Example.com:443", prod)).toEqual({ kind: "platform" });
  });

  it("treats every host under the platform domain except www as an unknown host (no subdomain stores)", () => {
    for (const host of ["Acme.Loja.Example.com.", "acme.loja.example.com:443", "a.b.loja.example.com", "api.loja.example.com", "ab.loja.example.com", "a--b.loja.example.com", "admin.loja.example.com", "www.acme.loja.example.com"]) {
      expect(classifyHost(host, prod)).toEqual({ kind: "invalid" });
    }
  });

  it("treats any other public hostname as a custom domain (lookalikes included, the API decides)", () => {
    expect(classifyHost("minhaloja.com.br", prod)).toEqual({ kind: "custom", hostname: "minhaloja.com.br" });
    expect(classifyHost("Shop.Minhaloja.com.br:8080", prod)).toEqual({ kind: "custom", hostname: "shop.minhaloja.com.br" });
    expect(classifyHost("evilloja.example.com", prod)).toEqual({ kind: "custom", hostname: "evilloja.example.com" });
  });

  it("never treats localhost, IPs, single labels or non-public suffixes as custom domains", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]:3000", "intranet", "loja.test", "loja.local", "loja.internal", "", null]) {
      expect(classifyHost(host, prod)).toEqual({ kind: "invalid" });
    }
  });
});

describe("classifyHost in development", () => {
  it("serves localhost and IPs as the platform root (path mode)", () => {
    expect(classifyHost("localhost:3002", dev)).toEqual({ kind: "platform" });
    expect(classifyHost("127.0.0.1:3002", dev)).toEqual({ kind: "platform" });
    expect(classifyHost("[::1]:3002", dev)).toEqual({ kind: "platform" });
    expect(classifyHost("192.168.0.10:3002", dev)).toEqual({ kind: "platform" });
  });

  it("pins DEV_STORE_SLUG to every loopback/IP host", () => {
    expect(classifyHost("localhost:3002", devPinned)).toEqual({ kind: "pinned", slug: "acme" });
    expect(classifyHost("192.168.0.10:3002", devPinned)).toEqual({ kind: "pinned", slug: "acme" });
  });

  it("does not support <slug>.localhost any more", () => {
    for (const host of ["acme.localhost:3002", "a.b.localhost", "admin.localhost"]) {
      expect(classifyHost(host, dev)).toEqual({ kind: "invalid" });
    }
  });

  it("still resolves real hostnames (hosts file entries) as custom domains", () => {
    expect(classifyHost("loja.minhaloja.com.br", dev)).toEqual({ kind: "custom", hostname: "loja.minhaloja.com.br" });
  });
});
