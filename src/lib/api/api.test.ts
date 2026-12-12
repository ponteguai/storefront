import { afterEach, describe, expect, it } from "vitest";
import { startFakeApi, json, type FakeApi } from "@/test/fake-api";
import { ApiError, createApiClient, parseRetryAfter, parseTotalCount } from "./client";
import { describeApiError } from "./messages";
import { createApiResolver } from "@/lib/tenancy/api-resolver";

const UUID = "11111111-1111-4111-8111-111111111111";
let api: FakeApi | null = null;

afterEach(async () => {
  await api?.close();
  api = null;
});

const profile = {
  slug: "acme",
  name: "Acme",
  description: null,
  logoUrl: "http://insecure.example.com/logo.png",
  primaryColor: "red",
  contactEmail: null,
  contactPhone: "+55 45 99999-0000",
  customDomain: null,
  redirectToSlug: null,
};

describe("createApiClient", () => {
  it("parses and sanitizes the store profile (non-https logo and invalid colors are dropped)", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, profile));
    const result = await createApiClient({ baseUrl: api.url }).getStore("acme");
    expect(result).toMatchObject({ slug: "acme", name: "Acme", logoUrl: null, primaryColor: null, contactPhone: "+55 45 99999-0000" });
    expect(api.requests[0]?.url).toBe("/v1/public/stores/acme");
  });

  it("keeps valid https logos and #rrggbb colors", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, { ...profile, logoUrl: "https://cdn.example.com/logo.png", primaryColor: "#AABBCC" }));
    const result = await createApiClient({ baseUrl: api.url }).getStore("acme");
    expect(result.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(result.primaryColor).toBe("#aabbcc");
  });

  it("builds the products query and keeps only https images", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 200, [
        { id: UUID, sku: "S1", name: "Tênis", description: "Linha 1\nLinha 2", imageUrls: ["https://cdn.example.com/a.jpg", "javascript:alert(1)", "data:text/html,x", "http://x.com/a.jpg"], priceCents: 12990, currency: "BRL" },
      ]),
    );
    const client = createApiClient({ baseUrl: api.url });
    const { items: products, total } = await client.listProducts("acme", { q: "tênis & meia", limit: 25, offset: 24 });
    expect(total).toBeNull(); // no X-Total-Count header: graceful fallback
    expect(products[0]?.imageUrls).toEqual(["https://cdn.example.com/a.jpg"]);
    expect(products[0]?.description).toBe("Linha 1\nLinha 2");
    const url = new URL(api.requests[0]?.url ?? "", "http://x");
    expect(url.pathname).toBe("/v1/public/stores/acme/products");
    expect(url.searchParams.get("q")).toBe("tênis & meia");
    expect(url.searchParams.get("limit")).toBe("25");
    expect(url.searchParams.get("offset")).toBe("24");
  });

  it("returns {items, total} from the X-Total-Count header (the body stays a plain array)", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, [], { "X-Total-Count": "137" }));
    expect(await createApiClient({ baseUrl: api.url }).listProducts("acme")).toEqual({ items: [], total: 137 });
  });

  it("ignores a malformed X-Total-Count instead of failing", async () => {
    for (const bad of ["abc", "-1", "1.5", "", "99999999999999999999", "12 34"]) {
      api = await startFakeApi((_req, res) => json(res, 200, [], { "X-Total-Count": bad }));
      expect((await createApiClient({ baseUrl: api.url }).listProducts("acme")).total, bad).toBeNull();
      await api.close();
      api = null;
    }
  });

  it("encodes path segments", async () => {
    api = await startFakeApi((_req, res) => json(res, 404, { error: { code: "not_found", message: "x" } }));
    await createApiClient({ baseUrl: api.url }).getProduct("acme", "../admin").catch(() => undefined);
    expect(api.requests[0]?.url).toBe("/v1/public/stores/acme/products/..%2Fadmin");
  });

  it("maps API errors, including Retry-After on 429", async () => {
    api = await startFakeApi((req, res) => {
      if (req.url.includes("limited")) return json(res, 429, { error: { code: "http_error", message: "ThrottlerException" } }, { "retry-after": "12" });
      if (req.url.includes("broken")) {
        res.writeHead(500, { "content-type": "text/html" });
        return void res.end("<h1>boom</h1>");
      }
      return json(res, 404, { error: { code: "not_found", message: "Store not found" } });
    });
    const client = createApiClient({ baseUrl: api.url });
    await expect(client.getStore("missing")).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(client.getStore("limited")).rejects.toMatchObject({ status: 429, retryAfterSeconds: 12, isRetryable: true });
    await expect(client.getStore("broken")).rejects.toMatchObject({ status: 500, code: "http_error", isRetryable: true });
  });

  it("rejects answers that break the contract", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, { lines: "nope" }));
    await expect(createApiClient({ baseUrl: api.url }).quote("acme", [{ productId: UUID, quantity: 1 }])).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("posts quote bodies as JSON", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 200, { lines: [{ productId: UUID, name: "Tênis", quantity: 2, unitPriceCents: 1000, lineTotalCents: 2000 }], totalCents: 2000, currency: "BRL" }),
    );
    const quote = await createApiClient({ baseUrl: api.url }).quote("acme", [{ productId: UUID, quantity: 2 }]);
    expect(quote.totalCents).toBe(2000);
    expect(api.requests[0]).toMatchObject({ method: "POST", url: "/v1/public/stores/acme/quote" });
    expect(JSON.parse(api.requests[0]?.body ?? "")).toEqual({ items: [{ productId: UUID, quantity: 2 }] });
    expect(api.requests[0]?.headers["content-type"]).toBe("application/json");
  });

  it("sends the Idempotency-Key header on checkout and sanitizes the payment URL", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 201, { reference: "AB12CD34", token: "t".repeat(43), status: "pending_payment", totalCents: 2000, items: [], checkoutUrl: "javascript:alert(1)", paymentIssue: "gateway_error" }),
    );
    const result = await createApiClient({ baseUrl: api.url }).checkout("acme", { items: [{ productId: UUID, quantity: 1 }], customer: { name: "Maria", phone: "+55 45 99999-0000" } }, "key-12345678");
    expect(api.requests[0]?.headers["idempotency-key"]).toBe("key-12345678");
    expect(result).toMatchObject({ checkoutUrl: null, paymentIssue: "gateway_error", reference: "AB12CD34" });
  });

  it("parses orders with several shipments and nullable fields", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 200, {
        reference: "AB12CD34",
        status: "in_fulfillment",
        totalCents: 3000,
        createdAt: "2026-12-01T12:00:00.000Z",
        store: { name: "Acme", slug: "acme" },
        shippingAddress: { recipientName: "João", postalCode: "85851000", street: "Av. Brasil", number: "100", complement: null, neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" },
        items: [{ description: "Tênis", quantity: 2, unitPriceCents: 1500 }],
        shipments: [
          { status: "posted", carrier: "Correios", trackingCode: "AA123456789BR", estimatedDeliveryDate: "2026-12-24", items: [{ description: "Tênis", quantity: 1 }] },
          { status: "pending", carrier: null, trackingCode: null, estimatedDeliveryDate: null, items: [{ description: "Tênis", quantity: 1 }] },
        ],
        payment: { status: "paid", checkoutUrl: null },
      }),
    );
    const order = await createApiClient({ baseUrl: api.url }).getOrder("t".repeat(43));
    expect(order.shipments).toHaveLength(2);
    expect(order.shipments[0]?.trackingCode).toBe("AA123456789BR");
    expect(order.payment).toEqual({ status: "paid", checkoutUrl: null });
    expect(order.shippingAddress).toMatchObject({ recipientName: "João", postalCode: "85851000", complement: null, state: "PR" });
  });

  it("reads orders without an address (pickup, or placed before addresses existed) as null", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 200, { reference: "AB12CD34", status: "paid", totalCents: 1, createdAt: "2026-12-01T12:00:00.000Z", store: { name: "Acme", slug: "acme" }, items: [], shipments: [], payment: null }),
    );
    const order = await createApiClient({ baseUrl: api.url }).getOrder("t".repeat(43));
    expect(order.shippingAddress).toBeNull();
  });

  it("sends the shipping address on checkout, and omits it for pickup", async () => {
    api = await startFakeApi((_req, res) =>
      json(res, 201, { reference: "AB12CD34", token: "t".repeat(43), status: "pending_payment", totalCents: 1, items: [], checkoutUrl: null, paymentIssue: null }),
    );
    const client = createApiClient({ baseUrl: api.url });
    const shippingAddress = { recipientName: "João", postalCode: "85851000", street: "Av. Brasil", number: "100", complement: null, neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" };
    const customer = { name: "Maria", phone: "+55 45 99999-0000" };
    await client.checkout("acme", { items: [{ productId: UUID, quantity: 1 }], customer, shippingAddress }, "key-12345678");
    await client.checkout("acme", { items: [{ productId: UUID, quantity: 1 }], customer }, "key-12345679");
    expect(JSON.parse(api.requests[0]?.body ?? "").shippingAddress).toEqual(shippingAddress);
    expect(JSON.parse(api.requests[1]?.body ?? "")).not.toHaveProperty("shippingAddress");
  });

  it("looks up a CEP (not tied to a store), keeping null street/neighborhood and normalizing blanks", async () => {
    api = await startFakeApi((req, res) =>
      req.url.endsWith("85850000")
        ? json(res, 200, { postalCode: "85850-000", street: null, neighborhood: " ", city: "Foz do Iguaçu ", state: "pr" })
        : json(res, 200, { postalCode: "85851-000", street: "Avenida Brasil", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" }),
    );
    const client = createApiClient({ baseUrl: api.url });
    expect(await client.lookupPostalCode("85851-000")).toEqual({ postalCode: "85851-000", street: "Avenida Brasil", neighborhood: "Centro", city: "Foz do Iguaçu", state: "PR" });
    expect(await client.lookupPostalCode("85850000")).toEqual({ postalCode: "85850-000", street: null, neighborhood: null, city: "Foz do Iguaçu", state: "PR" });
    expect(api.requests.map((request) => request.url)).toEqual(["/v1/public/postal-codes/85851-000", "/v1/public/postal-codes/85850000"]);
  });

  it("maps CEP lookup failures (404 unknown, 503 providers down) and contract breaks", async () => {
    api = await startFakeApi((req, res) => {
      if (req.url.endsWith("00000000")) return json(res, 404, { error: { code: "not_found", message: "Postal code not found" } });
      if (req.url.endsWith("11111111")) return json(res, 503, { error: { code: "unavailable", message: "down" } });
      return json(res, 200, { postalCode: "85851-000", street: "x" });
    });
    const client = createApiClient({ baseUrl: api.url });
    await expect(client.lookupPostalCode("00000000")).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(client.lookupPostalCode("11111111")).rejects.toMatchObject({ status: 503, isRetryable: true });
    await expect(client.lookupPostalCode("85851000")).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("reports an unreachable API as status 0 / network", async () => {
    const closed = await startFakeApi((_req, res) => json(res, 200, {}));
    const url = closed.url;
    await closed.close();
    await expect(createApiClient({ baseUrl: url }).getStore("acme")).rejects.toMatchObject({ status: 0, code: "network" });
  });

  it("times out slow answers and honors an external abort", async () => {
    api = await startFakeApi(() => {
      // never answers
    });
    const slow = createApiClient({ baseUrl: api.url, timeoutMs: 50 });
    await expect(slow.getStore("acme")).rejects.toMatchObject({ status: 0, code: "timeout" });

    const controller = new AbortController();
    const pending = createApiClient({ baseUrl: api.url }).getStore("acme", { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ status: 0, code: "aborted" });
  });
});

describe("parseTotalCount", () => {
  it("accepts non-negative integers only", () => {
    expect(parseTotalCount("0")).toBe(0);
    expect(parseTotalCount("137")).toBe(137);
    expect(parseTotalCount(" 24 ")).toBe(24);
    for (const bad of [null, undefined, "", "abc", "-1", "1.5", "1e3", "NaN", "9".repeat(20)]) expect(parseTotalCount(bad), String(bad)).toBeNull();
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates, with a ceiling", () => {
    expect(parseRetryAfter("12")).toBe(12);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter("99999")).toBe(3600);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("soon")).toBeNull();
    const future = new Date(Date.now() + 30_000).toUTCString();
    expect(parseRetryAfter(future)).toBeGreaterThanOrEqual(29);
  });
});

describe("describeApiError (pt-BR, never the API's English text)", () => {
  const err = (status: number, code = "http_error", retry: number | null = null) => new ApiError(status, code, "English message from the API", retry);

  it("explains network problems and timeouts", () => {
    expect(describeApiError(err(0, "network"), "checkout")).toMatch(/conectar/);
    expect(describeApiError(err(0, "timeout"), "checkout")).toMatch(/demorou/);
  });

  it("explains rate limits with the wait", () => {
    expect(describeApiError(err(429, "http_error", 30), "checkout")).toMatch(/30 segundos/);
    expect(describeApiError(err(429, "http_error", 120), "checkout")).toMatch(/2 minutos/);
    expect(describeApiError(err(429), "checkout")).toMatch(/alguns instantes/);
  });

  it("is contextual for 400 / 404 / 422 / 502", () => {
    expect(describeApiError(err(400), "checkout")).toMatch(/Confira seus dados/);
    expect(describeApiError(err(400), "quote")).toMatch(/não estão mais disponíveis/);
    expect(describeApiError(err(404), "order")).toBe("Pedido não encontrado.");
    expect(describeApiError(err(422), "payment")).toMatch(/aguardando pagamento/);
    expect(describeApiError(err(502), "payment")).toMatch(/provedor de pagamento/);
    expect(describeApiError(err(503), "catalog")).toMatch(/indisponível/);
  });

  it("never leaks the English API message", () => {
    for (const status of [0, 400, 404, 422, 429, 500, 502]) expect(describeApiError(err(status), "checkout")).not.toMatch(/English/);
    expect(describeApiError(new Error("x"), "checkout")).toMatch(/Tente novamente/);
  });
});

describe("createApiResolver (proxy lookups)", () => {
  const storefront = { slug: "acme", name: "Acme", mode: "path", customDomain: null, redirectToSlug: null, externalFrontendUrl: null };

  it("maps 200 to found, sending host and slug", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, storefront));
    const outcome = await createApiResolver(api.url)({ host: "loja.example.com", slug: "acme" });
    expect(outcome).toEqual({ status: "found", store: storefront });
    const url = new URL(api.requests[0]?.url ?? "", "http://x");
    expect(url.pathname).toBe("/v1/public/resolve");
    expect(url.searchParams.get("host")).toBe("loja.example.com");
    expect(url.searchParams.get("slug")).toBe("acme");
  });

  it("keeps the external frontend address only when it is an https URL (an older API sends none)", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, { ...storefront, externalFrontendUrl: "https://loja.exemplo.com.br" }));
    expect(await createApiResolver(api.url)({ slug: "acme" })).toMatchObject({ store: { externalFrontendUrl: "https://loja.exemplo.com.br/" } });
    await api.close();
    api = await startFakeApi((_req, res) => json(res, 200, { ...storefront, externalFrontendUrl: "javascript:alert(1)" }));
    expect(await createApiResolver(api.url)({ slug: "acme" })).toMatchObject({ store: { externalFrontendUrl: null } });
  });

  it("maps 404 to not_found, 429/5xx/garbage/network to error", async () => {
    let status = 404;
    api = await startFakeApi((_req, res) => json(res, status, { error: { code: "not_found", message: "Store not found" } }, status === 429 ? { "retry-after": "9" } : {}));
    const resolve = createApiResolver(api.url);
    expect(await resolve({ host: "x.com" })).toEqual({ status: "not_found" });
    status = 429;
    expect(await resolve({ host: "x.com" })).toEqual({ status: "error", retryAfterSeconds: 9 });
    status = 503;
    expect(await resolve({ host: "x.com" })).toEqual({ status: "error", retryAfterSeconds: null });
    status = 200;
    expect(await resolve({ host: "x.com" })).toEqual({ status: "error", retryAfterSeconds: null });
    const url = api.url;
    await api.close();
    expect(await createApiResolver(url)({ host: "x.com" })).toEqual({ status: "error", retryAfterSeconds: null });
    api = null;
  });

  it("asks for Next's data cache (30 s, tagged) keyed by the full URL; a data cache keyed that way never leaks one host's store to another", async () => {
    const stores: Record<string, unknown> = { "a.com": { ...storefront, slug: "a" }, "b.com": { ...storefront, slug: "b" } };
    const dataCache = new Map<string, Response>(); // what Next does: keyed by URL, only 200s are stored
    const inits: RequestInit[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const key = String(input);
      inits.push(init ?? {});
      const cached = dataCache.get(key);
      if (cached) return cached.clone();
      const host = new URL(key).searchParams.get("host") ?? "";
      const response = stores[host]
        ? new Response(JSON.stringify(stores[host]), { status: 200 })
        : new Response(JSON.stringify({ error: { code: "not_found", message: "x" } }), { status: 404 });
      if (response.status === 200) dataCache.set(key, response.clone());
      return response;
    }) as typeof fetch;
    const resolve = createApiResolver("http://api.test", fetchImpl);

    expect(await resolve({ host: "a.com" })).toMatchObject({ status: "found", store: { slug: "a" } });
    expect(await resolve({ host: "b.com" })).toMatchObject({ status: "found", store: { slug: "b" } });
    expect(await resolve({ host: "a.com" })).toMatchObject({ status: "found", store: { slug: "a" } });
    expect(await resolve({ host: "c.com" })).toEqual({ status: "not_found" });
    expect([...dataCache.keys()].sort()).toEqual(["http://api.test/v1/public/resolve?host=a.com", "http://api.test/v1/public/resolve?host=b.com"]);

    expect(inits[0]).toMatchObject({ next: { revalidate: 30, tags: ["host:a.com"] } });
    expect(inits[0]).not.toHaveProperty("cache");
    expect(inits[0]).not.toHaveProperty("headers.x-frontend-token");
    // Path mode: tagged by slug (the host param is the platform domain, shared by every store)
    await resolve({ slug: "acme", host: "loja.example.com" });
    expect(inits.at(-1)).toMatchObject({ next: { revalidate: 30, tags: ["slug:acme"] } });
  });
});

describe("createApiClient: per-call headers", () => {
  it("client-level headers go on every call, a call's own headers win, and a plain client (browser) sends none", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, []));
    const server = createApiClient({ baseUrl: api.url, headers: { "x-frontend-token": "tok" } });
    await server.listProducts("acme");
    await server.listProducts("acme", {}, { headers: { "x-frontend-token": "tok", "x-client-ip": "203.0.113.7" } });
    await createApiClient({ baseUrl: api.url }).listProducts("acme");
    expect(api.requests[0]?.headers["x-frontend-token"]).toBe("tok");
    expect(api.requests[0]?.headers["x-client-ip"]).toBeUndefined();
    expect(api.requests[1]?.headers).toMatchObject({ "x-frontend-token": "tok", "x-client-ip": "203.0.113.7" });
    expect(api.requests[2]?.headers["x-frontend-token"]).toBeUndefined();
  });

  it("resolver extra headers are sent on the lookup", async () => {
    api = await startFakeApi((_req, res) => json(res, 404, { error: { code: "not_found", message: "x" } }));
    await createApiResolver(api.url, undefined, undefined, { "x-frontend-token": "tok" })({ host: "a.com" });
    expect(api.requests[0]?.headers["x-frontend-token"]).toBe("tok");
  });

  it("sends the headers of the call (trusted frontend pair), not on other calls", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, []));
    const client = createApiClient({ baseUrl: api.url });
    await client.listProducts("acme", { q: "x" }, { cache: "no-store", headers: { "x-frontend-token": "tok", "x-client-ip": "203.0.113.7" } });
    await client.listProducts("acme");
    expect(api.requests[0]?.headers).toMatchObject({ "x-frontend-token": "tok", "x-client-ip": "203.0.113.7", accept: "application/json" });
    expect(api.requests[1]?.headers["x-frontend-token"]).toBeUndefined();
  });
});
