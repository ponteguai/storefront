import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { checkoutResultSchema, publicOrderSchema, storeProfileSchema } from "@/lib/api/schemas";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3002", "x-storefront-mode": "path" }),
}));

const profileBody = { slug: "acme", name: "Acme", description: null, logoUrl: null, primaryColor: null, contactEmail: null, contactPhone: null, customDomain: null, redirectToSlug: null };
const orderBody = { reference: "AB12CD34", status: "pending_payment", totalCents: 1000, createdAt: "2026-12-01T12:00:00.000Z", store: { name: "Acme", slug: "acme" }, items: [], shipments: [] };
const checkoutBody = { reference: "AB12CD34", token: "t", status: "pending_payment", totalCents: 1000, items: [], checkoutUrl: null, paymentIssue: null };

describe("testMode / isTest at the API boundary (older API: absent = false)", () => {
  it("reads the flag from the store profile, the checkout answer and the order page", () => {
    expect(storeProfileSchema.parse({ ...profileBody, testMode: true }).testMode).toBe(true);
    expect(checkoutResultSchema.parse({ ...checkoutBody, isTest: true }).isTest).toBe(true);
    expect(publicOrderSchema.parse({ ...orderBody, isTest: true }).isTest).toBe(true);
  });

  it("is false when the field is absent, null or not a literal boolean (and never fails the parse)", () => {
    for (const value of [undefined, null, false, "true", 1, {}]) {
      const extra = value === undefined ? {} : { testMode: value, isTest: value };
      expect(storeProfileSchema.parse({ ...profileBody, ...extra }).testMode, String(value)).toBe(value === true);
      expect(checkoutResultSchema.parse({ ...checkoutBody, ...extra }).isTest, String(value)).toBe(false);
      expect(publicOrderSchema.parse({ ...orderBody, ...extra }).isTest, String(value)).toBe(false);
    }
  });
});

describe("onlinePayments at the API boundary (older API: absent = true)", () => {
  it("only a literal false means the store has no payment gateway", () => {
    for (const value of [undefined, null, true, "false", 0, false]) {
      const extra = value === undefined ? {} : { onlinePayments: value };
      const expected = value !== false;
      expect(storeProfileSchema.parse({ ...profileBody, ...extra }).onlinePayments, String(value)).toBe(expected);
      expect(checkoutResultSchema.parse({ ...checkoutBody, ...extra }).onlinePayments, String(value)).toBe(expected);
      expect(publicOrderSchema.parse({ ...orderBody, ...extra }).onlinePayments, String(value)).toBe(expected);
    }
  });
});

describe("a store in test mode is not indexed", () => {
  let productCalls = 0;
  let testMode = true;

  beforeAll(() => {
    process.env.API_URL = "http://api.internal:3001";
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
    delete process.env.PLATFORM_DOMAIN;
    delete process.env.DEV_STORE_SLUG;
  });
  beforeEach(() => {
    productCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const { pathname } = new URL(String(input));
        if (pathname.endsWith("/products")) {
          productCalls += 1;
          return new Response("[]", { headers: { "content-type": "application/json", "x-total-count": "0" } });
        }
        return new Response(JSON.stringify({ ...profileBody, testMode }), { headers: { "content-type": "application/json" } });
      }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const params = { params: Promise.resolve({ slug: "acme" }) };

  it("the layout marks every page noindex,nofollow and does not touch the canonical URL", async () => {
    testMode = true;
    const { generateMetadata } = await import("@/app/s/[slug]/layout");
    const metadata = await generateMetadata(params);
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeUndefined();
  });

  it("a live store keeps the default robots of the root layout", async () => {
    testMode = false;
    const { generateMetadata } = await import("@/app/s/[slug]/layout");
    expect((await generateMetadata(params)).robots).toBeUndefined();
  });

  it("the sitemap is valid but empty and costs no catalog reads; robots.txt drops the Sitemap line", async () => {
    testMode = true;
    const sitemap = await import("@/app/s/[slug]/sitemap.xml/route");
    const response = await sitemap.GET(new Request("http://localhost:3002/acme/sitemap.xml"), params);
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(xml).toContain("<urlset");
    expect(xml).not.toContain("<url>");
    expect(productCalls).toBe(0);

    const robots = await import("@/app/s/[slug]/robots.txt/route");
    const txt = await (await robots.GET(new Request("http://localhost:3002/acme/robots.txt"), params)).text();
    expect(txt).toContain("Allow: /");
    expect(txt).not.toContain("Sitemap:");
  });

  it("a live store still lists its pages", async () => {
    testMode = false;
    const sitemap = await import("@/app/s/[slug]/sitemap.xml/route");
    const xml = await (await sitemap.GET(new Request("http://localhost:3002/acme/sitemap.xml"), params)).text();
    expect(xml).toContain("<loc>http://localhost:3002/acme</loc>");
    expect(productCalls).toBe(1);

    const robots = await import("@/app/s/[slug]/robots.txt/route");
    const txt = await (await robots.GET(new Request("http://localhost:3002/acme/robots.txt"), params)).text();
    expect(txt).toContain("Sitemap: http://localhost:3002/acme/sitemap.xml");
  });
});
