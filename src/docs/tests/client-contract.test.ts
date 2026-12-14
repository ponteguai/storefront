import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createStorefrontClient, StorefrontError } from "@content/snippets/storefront-client";
import { hasMethod, matchSpecPaths } from "../lib/specs";
import { repoRoot, schemaValidator, specs } from "./helpers";

interface Call {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

function fakeFetch(respond: (call: Call) => { status?: number; body?: unknown; headers?: Record<string, string> }) {
  const calls: Call[] = [];
  const impl = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      method: init?.method ?? "GET",
      url: new URL(String(input)),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const { status = 200, body = {}, headers = {} } = respond(call);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  }) as typeof fetch;
  return { calls, impl };
}

const ID = "0b9f6c8e-5d2a-4c1e-9a77-3f1d2c4b5a60";
const TOKEN = "k3Jq8vZ0mR2xN7bYtP5wL9cHdA4sUeG1fXoV6iKnTzE";
const operationFor = (call: Call) => {
  const templates = matchSpecPaths(specs.public, call.url.pathname);
  expect(templates, `${call.method} ${call.url.pathname} is not in the public spec`).toHaveLength(1);
  expect(hasMethod(specs.public, templates[0]!, call.method), `${call.method} ${templates[0]}`).toBe(true);
  return specs.public.paths[templates[0]!]![call.method.toLowerCase()] as {
    parameters?: ({ name: string; in: string; $ref?: string })[];
    requestBody?: { content: { "application/json": { schema: unknown } } };
  };
};

describe("the typed client only does what the public contract allows", () => {
  const validate = schemaValidator("public");

  it("every call is an existing operation, with declared query parameters and headers and valid bodies", async () => {
    const { calls, impl } = fakeFetch((call) => ({ body: call.url.pathname.endsWith("/products") ? [] : {} }));
    const shop = createStorefrontClient({ baseUrl: "https://api.example.com/", slug: "minha-loja", fetch: impl });

    await shop.resolveStore({ host: "shop.example.org" });
    await shop.resolveStore({ slug: "minha-loja" });
    await shop.getStore();
    await shop.listProducts({ q: "mug", limit: 24, offset: 48 });
    await shop.getProduct(ID);
    await shop.quoteCart([{ productId: ID, quantity: 2 }]);
    await shop.lookupPostalCode("85851-000");
    await shop.checkout(
      {
        items: [{ productId: ID, quantity: 1 }],
        customer: { name: "Maria", email: "maria@example.com" },
        shippingAddress: { recipientName: "Maria", postalCode: "85851-000", street: "Av. Brasil", number: "1", neighborhood: "Centro", city: "Foz", state: "PR" },
      },
      "6f1c1a52-6c0e-4c63-8d79-0f8a5a1b7c11",
    );
    await shop.getOrder(TOKEN);
    await shop.createPaymentLink(TOKEN, { acceptedMethods: ["pix"], maxInstallments: 3 });

    expect(calls.map((call) => `${call.method} ${call.url.pathname}`)).toEqual([
      "GET /v1/public/resolve",
      "GET /v1/public/resolve",
      "GET /v1/public/stores/minha-loja",
      "GET /v1/public/stores/minha-loja/products",
      `GET /v1/public/stores/minha-loja/products/${ID}`,
      "POST /v1/public/stores/minha-loja/quote",
      "GET /v1/public/postal-codes/85851-000",
      "POST /v1/public/stores/minha-loja/checkout",
      `GET /v1/public/orders/${TOKEN}`,
      `POST /v1/public/orders/${TOKEN}/payment-link`,
    ]);

    for (const call of calls) {
      const operation = operationFor(call);
      const declared = (operation.parameters ?? []).map((parameter) => (parameter.$ref ? parameter.$ref.split("/").pop()! : parameter.name));
      const headers = declared.filter((name) => name === "Idempotency-Key");
      for (const name of call.url.searchParams.keys()) expect(declared, `query ${name}`).toContain(name);
      for (const name of Object.keys(call.headers).filter((header) => header.toLowerCase() === "idempotency-key")) expect(headers).toContain(name);
      if (call.body !== undefined) {
        const schema = (operation.requestBody!.content["application/json"].schema as { $ref: string }).$ref.split("/").pop()!;
        expect(validate(schema, call.body), `${call.method} ${call.url.pathname} body`).toEqual([]);
      }
    }
    const checkout = calls.find((call) => call.url.pathname.endsWith("/checkout"))!;
    expect(checkout.headers["Idempotency-Key"]).toBe("6f1c1a52-6c0e-4c63-8d79-0f8a5a1b7c11");
    expect(calls[3]!.url.search).toBe("?q=mug&limit=24&offset=48");
    expect(calls[0]!.url.search).toBe("?host=shop.example.org");
  });

  it("generates an idempotency key when none is given and encodes path parameters", async () => {
    const { calls, impl } = fakeFetch(() => ({ status: 201, body: {} }));
    const shop = createStorefrontClient({ baseUrl: "https://api.example.com", slug: "minha-loja", fetch: impl });
    await shop.checkout({ items: [{ productId: ID, quantity: 1 }], customer: { name: "M", phone: "+55 45 99999-0000" } });
    expect(calls[0]!.headers["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    await shop.getProduct("a/b");
    expect(calls[1]!.url.pathname).toBe("/v1/public/stores/minha-loja/products/a%2Fb");
  });

  it("reads X-Total-Count and returns null when it is missing or malformed", async () => {
    const withHeader = fakeFetch(() => ({ body: [], headers: { "X-Total-Count": "137" } }));
    expect((await createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: withHeader.impl }).listProducts()).total).toBe(137);
    const without = fakeFetch(() => ({ body: [] }));
    expect((await createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: without.impl }).listProducts()).total).toBeNull();
    const bad = fakeFetch(() => ({ body: [], headers: { "X-Total-Count": "12abc" } }));
    expect((await createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: bad.impl }).listProducts()).total).toBeNull();
  });

  it("turns error responses into StorefrontError with code, request id and Retry-After", async () => {
    const limited = fakeFetch(() => ({
      status: 429,
      body: { error: { code: "http_error", message: "Too many requests", requestId: "req-12345678" } },
      headers: { "Retry-After": "7" },
    }));
    const shop = createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: limited.impl });
    const error = await shop.getStore().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StorefrontError);
    expect(error).toMatchObject({ status: 429, code: "http_error", requestId: "req-12345678", retryAfterSeconds: 7 });

    const headerOnly = fakeFetch(() => ({ status: 404, body: { error: { code: "not_found", message: "no" } }, headers: { "X-Request-Id": "hdr-12345678" } }));
    await expect(createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: headerOnly.impl }).getStore()).rejects.toMatchObject({
      status: 404,
      requestId: "hdr-12345678",
    });
  });

  it("reports status 0 when the request never gets an answer", async () => {
    const offline = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    await expect(createStorefrontClient({ baseUrl: "https://a.test", slug: "loja", fetch: offline }).getStore()).rejects.toMatchObject({ status: 0, code: "network_error" });
  });
});

describe("the typed client's interfaces match the schemas of the spec", () => {
  const source = fs.readFileSync(path.join(repoRoot, "content", "snippets", "storefront-client.ts"), "utf8").replace(/\r\n/g, "\n");
  const interfaceKeys = (name: string): string[] => {
    const body = new RegExp(`export interface ${name} \\{\\n([\\s\\S]*?)\\n\\}`).exec(source)?.[1];
    expect(body, `interface ${name}`).toBeDefined();
    return [...body!.matchAll(/^ {2}(\w+)\??:/gm)].map((match) => match[1]!).sort();
  };
  const schemaKeys = (name: string): string[] => Object.keys((specs.public.components!.schemas![name] as { properties: object }).properties).sort();

  it.each([
    ["Storefront", "Storefront"],
    ["StoreProfile", "StoreProfile"],
    ["StoreTheme", "StoreTheme"],
    ["Product", "Product"],
    ["Facets", "Facets"],
    ["CartItem", "CartItem"],
    ["Quote", "Quote"],
    ["ShippingAddress", "ShippingAddress"],
    ["PostalCodeAddress", "PostalCodeAddress"],
    ["CheckoutRequest", "CheckoutRequest"],
    ["CheckoutResult", "CheckoutResult"],
    ["PublicOrder", "PublicOrder"],
  ])("%s", (iface, schema) => {
    expect(interfaceKeys(iface)).toEqual(schemaKeys(schema));
  });
});
