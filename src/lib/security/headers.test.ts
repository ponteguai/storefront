import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { buildCsp, sentryOriginFromDsn } from "./csp";
import { buildHeaderRules, previewResponseHeaders, resolveHeaders } from "./headers";

const API = "https://api.example.com";
const prodRules = buildHeaderRules({ apiOrigin: API, dev: false });

describe("security headers for regular pages", () => {
  const headers = resolveHeaders(prodRules, { query: [] });

  it("sends HSTS, nosniff, a referrer policy and a locked-down permissions policy", () => {
    expect(headers["strict-transport-security"]).toMatch(/max-age=\d{8,}/);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["permissions-policy"]).toContain("microphone=()");
    expect(headers["permissions-policy"]).toContain("geolocation=()");
    expect(headers["x-permitted-cross-domain-policies"]).toBe("none");
  });

  it("denies framing twice over (X-Frame-Options and CSP frame-ancestors)", () => {
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  it("builds a CSP that allows the API origin for the browser calls and tenant images over https only", () => {
    const csp = headers["content-security-policy"] ?? "";
    expect(csp).toContain(`connect-src 'self' ${API}`);
    expect(csp).toContain("img-src 'self' data: blob: https:");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/(default|script|connect)-src[^;]*\*/);
    expect(csp).not.toMatch(/img-src[^;]*\shttp:/);
  });

  it("relaxes only what development needs", () => {
    const dev = resolveHeaders(buildHeaderRules({ apiOrigin: "http://localhost:3001", dev: true }), { query: [] })["content-security-policy"] ?? "";
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws:");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
});

describe("error tracker origin in connect-src", () => {
  it("derives the ingest origin from the DSN (never hard-coded) and ignores anything unusable", () => {
    expect(sentryOriginFromDsn("https://abc123@o42.ingest.de.sentry.io/7")).toBe("https://o42.ingest.de.sentry.io");
    expect(sentryOriginFromDsn("https://abc@errors.example.com:8443/1")).toBe("https://errors.example.com:8443");
    for (const dsn of [undefined, null, "", "  ", "not a url", "javascript:alert(1)", "ftp://k@host/1"]) expect(sentryOriginFromDsn(dsn)).toBeNull();
  });

  it("adds it next to the API origin, and only the origin (no key, no project path)", () => {
    const sentryOrigin = sentryOriginFromDsn("https://abc123@o42.ingest.sentry.io/7");
    const csp = resolveHeaders(buildHeaderRules({ apiOrigin: API, dev: false, sentryOrigin }), { query: [] })["content-security-policy"] ?? "";
    expect(csp).toContain(`connect-src 'self' ${API} https://o42.ingest.sentry.io;`);
    expect(csp).not.toContain("abc123");
    expect(csp).not.toMatch(/connect-src[^;]*\*/);
    const preview = previewResponseHeaders({ apiOrigin: API, dev: false, dashboardOrigins: undefined, sentryOrigin })["content-security-policy"] ?? "";
    expect(preview).toContain(`connect-src 'self' ${API} https://o42.ingest.sentry.io;`);
  });

  it("leaves the CSP exactly as before without a DSN, and does not repeat an origin", () => {
    const without = resolveHeaders(buildHeaderRules({ apiOrigin: API, dev: false, sentryOrigin: null }), { query: [] })["content-security-policy"];
    expect(without).toBe(resolveHeaders(prodRules, { query: [] })["content-security-policy"]);
    expect(without).toContain(`connect-src 'self' ${API};`);
    expect(buildCsp({ apiOrigin: API, dev: false, sentryOrigin: API })).toContain(`connect-src 'self' ${API};`);
  });
});

describe("design preview (?preview=)", () => {
  it("is the only kind of request without X-Frame-Options and the static CSP", () => {
    const preview = resolveHeaders(prodRules, { query: ["preview"] });
    expect(preview["x-frame-options"]).toBeUndefined();
    expect(preview["content-security-policy"]).toBeUndefined();
    // everything else still applies
    expect(preview["strict-transport-security"]).toBeDefined();
    expect(preview["x-content-type-options"]).toBe("nosniff");
    expect(preview["referrer-policy"]).toBeDefined();
    // and a different query keeps the protection
    expect(resolveHeaders(prodRules, { query: ["q", "pagina"] })["x-frame-options"]).toBe("DENY");
  });

  it("gets its own CSP from the proxy: framable by this site and the dashboard origins only", () => {
    const headers = previewResponseHeaders({ apiOrigin: API, dev: false, dashboardOrigins: "https://painel.example.com, http://localhost:5173" });
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'self' https://painel.example.com http://localhost:5173");
    expect(headers["content-security-policy"]).not.toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain(`connect-src 'self' ${API}`);
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(Object.keys(headers)).not.toContain("x-frame-options");
  });

  it("without DASHBOARD_ORIGINS a preview can only be framed by the site itself (never by anyone)", () => {
    for (const origins of [undefined, "", "javascript:alert(1), *, https://x.com/path"]) {
      const csp = previewResponseHeaders({ apiOrigin: API, dev: false, dashboardOrigins: origins })["content-security-policy"] ?? "";
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).not.toMatch(/frame-ancestors[^;]*\*/);
    }
  });
});

describe("secret order pages", () => {
  it("never leak the URL: no referrer, no indexing, no caching (path and host modes)", () => {
    for (const source of ["/pedido/:path*", "/:slug/pedido/:path*"]) {
      const rule = prodRules.find((candidate) => candidate.source === source);
      const map = Object.fromEntries((rule?.headers ?? []).map((header) => [header.key.toLowerCase(), header.value]));
      expect(map["referrer-policy"]).toBe("no-referrer");
      expect(map["x-robots-tag"]).toContain("noindex");
      expect(map["cache-control"]).toBe("no-store");
    }
  });

  it("comes after the generic rules, so it wins for the same header", () => {
    const generic = prodRules.findIndex((rule) => rule.source === "/:path*" && rule.headers.some((header) => header.key === "Referrer-Policy"));
    const order = prodRules.findIndex((rule) => rule.source === "/pedido/:path*");
    expect(order).toBeGreaterThan(generic);
  });
});

describe("next.config.ts", () => {
  it("wires the rules, builds a standalone server and hides the framework", async () => {
    const rules = await nextConfig.headers?.();
    expect(rules).toBeDefined();
    expect(rules?.some((rule) => rule.headers.some((header) => header.key === "Content-Security-Policy"))).toBe(true);
    expect(rules?.some((rule) => rule.missing?.some((condition) => condition.key === "preview"))).toBe(true);
    expect(nextConfig.output).toBe("standalone");
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
