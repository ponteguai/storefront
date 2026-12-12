import { describe, expect, it } from "vitest";
import { shouldReportError, shouldReportEvent } from "./report-filter";
import { buildSentryOptions, parseSampleRate } from "./sentry-options";
import { scrubSentryBreadcrumb, scrubSentryEvent, scrubSentrySpan, scrubString, scrubUrl } from "./scrub";

const TRUST_TOKEN = "trust-token-0123456789abcdef";
const ORDER_TOKEN = "k3Jx9QmZpT7vLw2RbNc8YdHs5GfA1eUo";

describe("scrubString / scrubUrl", () => {
  it("masks the order token in every URL shape and keeps the route readable", () => {
    expect(scrubUrl(`https://loja.example.com/pedido/${ORDER_TOKEN}`)).toBe("https://loja.example.com/pedido/[token]");
    expect(scrubUrl(`/demo/pedido/${ORDER_TOKEN}?utm=1#x`)).toBe("/demo/pedido/[token]");
    expect(scrubString(`GET /s/demo/pedido/${ORDER_TOKEN} 500`)).toBe("GET /s/demo/pedido/[token] 500");
    expect(scrubString(`Failed: https://api.example.com/v1/public/orders/${ORDER_TOKEN}/payment-link`)).toBe("Failed: https://api.example.com/v1/public/orders/[token]/payment-link");
    // already-parameterized route names are left alone
    expect(scrubString("GET /s/[slug]/pedido/[token]")).toBe("GET /s/[slug]/pedido/[token]");
  });

  it("drops query strings and fragments, credentials, and non-http placeholders", () => {
    expect(scrubUrl("https://loja.example.com/produto/1?q=maria&preview=abc123#top")).toBe("https://loja.example.com/produto/1");
    expect(scrubUrl("https://user:pass@loja.example.com/x")).toBe("https://loja.example.com/x");
    expect(scrubString("fetch /api?token=abc&x=1 failed")).toBe("fetch /api?[query] failed");
  });

  it("masks e-mails, bearer values, long opaque ids and the literal trust token, but keeps UUIDs and versions", () => {
    const text = scrubString(`maria@example.com Bearer abcdefghij1234 id ${ORDER_TOKEN} ${TRUST_TOKEN}`, [TRUST_TOKEN]);
    expect(text).not.toMatch(/maria@|abcdefghij1234|k3Jx9Q|trust-token/);
    expect(scrubString("order 123e4567-e89b-12d3-a456-426614174000 on ponteguai-storefront@0.1.0")).toBe("order 123e4567-e89b-12d3-a456-426614174000 on ponteguai-storefront@0.1.0");
  });
});

describe("scrubSentryEvent", () => {
  const event = {
    message: `boom for ana@example.com at /pedido/${ORDER_TOKEN}`,
    transaction: `GET /pedido/${ORDER_TOKEN}`,
    user: { id: "u1", email: "ana@example.com", ip_address: "1.2.3.4" },
    request: {
      method: "POST",
      url: `https://loja.example.com/pedido/${ORDER_TOKEN}?token=${ORDER_TOKEN}`,
      query_string: `token=${ORDER_TOKEN}`,
      cookies: { sid: "secret" },
      data: { name: "Ana", email: "ana@example.com", phone: "11999999999", address: "Rua A, 1" },
      headers: {
        cookie: "sid=1",
        Authorization: "Bearer abcdefghijkl",
        "X-Frontend-Token": TRUST_TOKEN,
        "x-client-ip": "1.2.3.4",
        referer: `https://loja.example.com/pedido/${ORDER_TOKEN}`,
        "User-Agent": "jest",
        "content-type": "application/json",
      },
    },
    exception: { values: [{ type: "Error", value: `fetch /pedido/${ORDER_TOKEN} failed`, stacktrace: { frames: [{ filename: "a.js", vars: { email: "ana@example.com" } }] } }] },
    extra: { email: "ana@example.com", note: `x ${TRUST_TOKEN}` },
    contexts: { trace: { description: `GET /pedido/${ORDER_TOKEN}`, data: { "http.url": `https://api.example.com/v1/public/orders/${ORDER_TOKEN}?t=1` } } },
    breadcrumbs: [
      { category: "console", message: "buyer typed ana@example.com" },
      { category: "fetch", data: { url: `https://api.example.com/v1/public/orders/${ORDER_TOKEN}?x=1`, method: "GET", body: "{}" } },
      { category: "navigation", data: { from: "/carrinho", to: `/pedido/${ORDER_TOKEN}` } },
    ],
    spans: [{ description: `GET https://api.example.com/v1/public/orders/${ORDER_TOKEN}`, data: { "url.full": `https://api.example.com/v1/public/orders/${ORDER_TOKEN}?a=b` } }],
  };
  const clean = scrubSentryEvent(event, [TRUST_TOKEN]);
  const json = JSON.stringify(clean);

  it("never lets the order token, the trust token, e-mails or personal fields through", () => {
    expect(json).not.toContain(ORDER_TOKEN);
    expect(json).not.toContain(TRUST_TOKEN);
    expect(json).not.toContain("ana@example.com");
    expect(json).not.toContain("11999999999");
    expect(json).not.toContain("Rua A");
    expect(json).not.toContain("1.2.3.4");
  });

  it("keeps only method, path and a header allowlist of the request, and no user", () => {
    expect(clean.request).toEqual({
      method: "POST",
      url: "https://loja.example.com/pedido/[token]",
      headers: { "User-Agent": "jest", "content-type": "application/json" },
    });
    expect(clean).not.toHaveProperty("user");
    expect(clean.transaction).toBe("GET /pedido/[token]");
  });

  it("drops console breadcrumbs, scrubs the others and the span URLs, and strips frame variables", () => {
    expect(clean.breadcrumbs).toHaveLength(2);
    expect(clean.breadcrumbs[0]?.data).toMatchObject({ url: "https://api.example.com/v1/public/orders/[token]", method: "GET" });
    expect(clean.breadcrumbs[1]?.data).toEqual({ from: "/carrinho", to: "/pedido/[token]" });
    expect(clean.spans[0]?.description).toBe("GET https://api.example.com/v1/public/orders/[token]");
    expect(clean.exception.values[0]?.stacktrace?.frames[0]).toEqual({ filename: "a.js" });
  });

  it("scrubs spans and breadcrumbs handed to the dedicated hooks", () => {
    expect(scrubSentryBreadcrumb({ category: "console", message: "x" })).toBeNull();
    expect(scrubSentrySpan({ description: `GET /pedido/${ORDER_TOKEN}` }).description).toBe("GET /pedido/[token]");
  });
});

describe("shouldReportError", () => {
  const apiError = (status: number, code = "x") => Object.assign(new Error("api"), { name: "ApiError", status, code });

  it("ignores Next.js redirect / not-found control flow", () => {
    expect(shouldReportError(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/x;307;" }), "server")).toBe(false);
    expect(shouldReportError(Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_NOT_FOUND" }), "server")).toBe(false);
    expect(shouldReportError(Object.assign(new Error("x"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" }), "server")).toBe(false);
    expect(shouldReportError(new Error("NEXT_REDIRECT"), "browser")).toBe(false);
  });

  it("ignores aborted requests", () => {
    expect(shouldReportError(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }), "browser")).toBe(false);
    expect(shouldReportError(apiError(0, "aborted"), "server")).toBe(false);
    expect(shouldReportError("signal is aborted without reason", "browser")).toBe(false);
  });

  it("ignores ApiError 4xx but reports 5xx and unexpected errors", () => {
    for (const status of [400, 404, 409, 422, 429]) expect(shouldReportError(apiError(status), "server")).toBe(false);
    expect(shouldReportError(apiError(500), "server")).toBe(true);
    expect(shouldReportError(apiError(503), "browser")).toBe(true);
    expect(shouldReportError(new TypeError("x is undefined"), "browser")).toBe(true);
    expect(shouldReportError(undefined, "server")).toBe(true);
  });

  it("reports an unreachable API from the server but not from a buyer's browser", () => {
    expect(shouldReportError(apiError(0, "network"), "server")).toBe(true);
    expect(shouldReportError(apiError(0, "timeout"), "browser")).toBe(false);
  });

  it("falls back to the event's own exception when the original one is gone", () => {
    const event = { exception: { values: [{ type: "Error", value: "NEXT_REDIRECT" }] } };
    expect(shouldReportEvent(event, undefined, "server")).toBe(false);
    expect(shouldReportEvent({ message: "hello" }, undefined, "server")).toBe(true);
    expect(shouldReportEvent(event, new Error("real bug"), "server")).toBe(true);
  });
});

describe("buildSentryOptions", () => {
  it("is null (nothing initialised) when the DSN is empty", () => {
    for (const dsn of [undefined, "", "   "]) expect(buildSentryOptions({ dsn, release: "0.1.0" }, "server")).toBeNull();
  });

  it("is private by default: no PII, no replay, no trace propagation, release and environment applied", () => {
    const server = buildSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", release: "0.1.0", nodeEnv: "production", secrets: [TRUST_TOKEN] }, "server");
    expect(server).toMatchObject({ dsn: "https://k@o1.ingest.sentry.io/2", release: "0.1.0", environment: "production", sendDefaultPii: false, tracesSampleRate: 0, tracePropagationTargets: [] });
    const browser = buildSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", release: "0.1.0", environment: "staging" }, "browser");
    expect(browser).toMatchObject({ environment: "staging", release: "0.1.0", replaysSessionSampleRate: 0, replaysOnErrorSampleRate: 0 });
    expect(browser).not.toHaveProperty("tracesSampleRate");
  });

  it("parses the traces sample rate defensively", () => {
    expect(parseSampleRate("0.25")).toBe(0.25);
    for (const raw of [undefined, "", "abc", "-1", "2"]) expect(parseSampleRate(raw)).toBe(0);
  });

  it("scrubs and filters in beforeSend, including the trust token wherever it shows up", () => {
    const options = buildSentryOptions({ dsn: "https://k@o1.ingest.sentry.io/2", secrets: [TRUST_TOKEN] }, "server");
    const sent = options?.beforeSend({ message: `leak ${TRUST_TOKEN}`, request: { headers: { "x-frontend-token": TRUST_TOKEN } } });
    expect(JSON.stringify(sent)).not.toContain(TRUST_TOKEN);
    expect(options?.beforeSend({ message: "x" }, { originalException: Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/;307;" }) })).toBeNull();
  });
});
