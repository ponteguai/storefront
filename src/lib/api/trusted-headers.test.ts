import { describe, expect, it } from "vitest";
import { buildTrustedFrontendHeaders, frontendTokenHeaders, parseSingleIp, resolveClientIp } from "./trusted-headers";

const reader = (headers: Record<string, string>) => (name: string) => headers[name] ?? null;
const TOKEN = "t".repeat(40);
const VERCEL = { VERCEL: "1", FRONTEND_TRUST_TOKEN: TOKEN };

describe("parseSingleIp", () => {
  it("accepts one IPv4 or IPv6 address", () => {
    expect(parseSingleIp("203.0.113.7")).toBe("203.0.113.7");
    expect(parseSingleIp(" 203.0.113.7 ")).toBe("203.0.113.7");
    expect(parseSingleIp("2001:db8::1")).toBe("2001:db8::1");
    expect(parseSingleIp("::ffff:203.0.113.7")).toBe("::ffff:203.0.113.7");
  });

  it("rejects lists, ports, brackets, zones, names and garbage", () => {
    for (const bad of ["", "   ", null, undefined, "1.2.3.4, 5.6.7.8", "1.2.3.4:443", "[2001:db8::1]", "fe80::1%eth0", "999.1.1.1", "example.com", "1.2.3", "1.2.3.4\r\nx-evil: 1", "unknown", "a".repeat(60)]) {
      expect(parseSingleIp(bad), String(bad)).toBeNull();
    }
  });
});

describe("resolveClientIp", () => {
  it("on Vercel prefers x-vercel-forwarded-for, then the first x-forwarded-for entry", () => {
    expect(resolveClientIp(reader({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "198.51.100.1" }), VERCEL)).toBe("203.0.113.7");
    expect(resolveClientIp(reader({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }), VERCEL)).toBe("203.0.113.7");
    expect(resolveClientIp(reader({ "x-forwarded-for": "2001:db8::5" }), VERCEL)).toBe("2001:db8::5");
  });

  it("a garbage first entry is not replaced by a later (possibly forged) one", () => {
    expect(resolveClientIp(reader({ "x-forwarded-for": "garbage, 198.51.100.1" }), VERCEL)).toBeNull();
  });

  it("ignores every forwarding header when neither Vercel nor TRUST_FORWARDED_FOR vouches for them (spoofing)", () => {
    const spoofed = reader({ "x-forwarded-for": "198.51.100.9", "x-vercel-forwarded-for": "198.51.100.9", "x-real-ip": "198.51.100.9" });
    expect(resolveClientIp(spoofed, {})).toBeNull();
    expect(resolveClientIp(spoofed, { VERCEL: "0" })).toBeNull();
    expect(resolveClientIp(spoofed, { TRUST_FORWARDED_FOR: "yes" })).toBeNull();
  });

  it("self-hosted behind an overwriting proxy (TRUST_FORWARDED_FOR=true) uses x-forwarded-for only", () => {
    const env = { TRUST_FORWARDED_FOR: "true" };
    expect(resolveClientIp(reader({ "x-forwarded-for": "203.0.113.7" }), env)).toBe("203.0.113.7");
    // x-vercel-forwarded-for is client-controlled off Vercel
    expect(resolveClientIp(reader({ "x-vercel-forwarded-for": "198.51.100.9" }), env)).toBeNull();
  });
});

describe("frontendTokenHeaders", () => {
  it("is the token alone (a constant, so it never fragments Next's fetch cache), or nothing when unset/blank", () => {
    expect(frontendTokenHeaders({ FRONTEND_TRUST_TOKEN: ` ${TOKEN} ` })).toEqual({ "x-frontend-token": TOKEN });
    expect(frontendTokenHeaders({})).toEqual({});
    expect(frontendTokenHeaders({ FRONTEND_TRUST_TOKEN: "  " })).toEqual({});
  });
});

describe("buildTrustedFrontendHeaders", () => {
  it("sends the token and the address together", () => {
    expect(buildTrustedFrontendHeaders(reader({ "x-vercel-forwarded-for": "203.0.113.7" }), VERCEL)).toEqual({
      "x-frontend-token": TOKEN,
      "x-client-ip": "203.0.113.7",
    });
  });

  it("sends nothing without FRONTEND_TRUST_TOKEN (unset, empty or blank)", () => {
    const read = reader({ "x-vercel-forwarded-for": "203.0.113.7" });
    expect(buildTrustedFrontendHeaders(read, { VERCEL: "1" })).toEqual({});
    expect(buildTrustedFrontendHeaders(read, { VERCEL: "1", FRONTEND_TRUST_TOKEN: "" })).toEqual({});
    expect(buildTrustedFrontendHeaders(read, { VERCEL: "1", FRONTEND_TRUST_TOKEN: "   " })).toEqual({});
  });

  it("sends nothing (never a lone token) when there is no trustworthy address", () => {
    expect(buildTrustedFrontendHeaders(reader({}), VERCEL)).toEqual({});
    expect(buildTrustedFrontendHeaders(reader({ "x-forwarded-for": "198.51.100.9" }), { FRONTEND_TRUST_TOKEN: TOKEN })).toEqual({});
    expect(buildTrustedFrontendHeaders(reader({ "x-forwarded-for": "not-an-ip" }), VERCEL)).toEqual({});
  });

  it("works for IPv6 and drops a client-supplied x-client-ip (only the edge-provided address is used)", () => {
    const headers = buildTrustedFrontendHeaders(reader({ "x-forwarded-for": "2001:db8::1", "x-client-ip": "198.51.100.9", "x-frontend-token": "forged" }), VERCEL);
    expect(headers).toEqual({ "x-frontend-token": TOKEN, "x-client-ip": "2001:db8::1" });
  });
});
