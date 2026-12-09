import { describe, expect, it, vi } from "vitest";
import { ApiError, type ApiClient } from "@/lib/api/client";
import type { Quote } from "@/lib/api/schemas";
import { quoteWithRecovery } from "./recovery";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";

const quoteOf = (ids: string[]): Quote => ({
  lines: ids.map((productId) => ({ productId, name: `P-${productId.slice(0, 1)}`, quantity: 1, unitPriceCents: 1000, lineTotalCents: 1000 })),
  totalCents: ids.length * 1000,
  currency: "BRL",
});

function fakeApi(options: { gone?: string[]; transient?: ApiError }) {
  const quote = vi.fn<ApiClient["quote"]>(async (_slug, items) => {
    if (items.some((item) => options.gone?.includes(item.productId))) throw new ApiError(400, "validation_error", "product is not available");
    return quoteOf(items.map((item) => item.productId));
  });
  const getProduct = vi.fn<ApiClient["getProduct"]>(async (_slug, id) => {
    if (options.transient) throw options.transient;
    if (options.gone?.includes(id)) throw new ApiError(404, "not_found", "Product");
    return { id, sku: "", name: "x", description: null, imageUrls: [], priceCents: 1000, currency: "BRL" };
  });
  return { quote, getProduct };
}

const items = [A, B, C].map((productId) => ({ productId, quantity: 1 }));

describe("quoteWithRecovery", () => {
  it("returns the quote when everything is available", async () => {
    const api = fakeApi({});
    const result = await quoteWithRecovery(api, "acme", items);
    expect(result.removedIds).toEqual([]);
    expect(result.quote?.lines).toHaveLength(3);
    expect(api.getProduct).not.toHaveBeenCalled();
  });

  it("on 400 checks line by line, reports the vanished products and prices the rest", async () => {
    const api = fakeApi({ gone: [B] });
    const result = await quoteWithRecovery(api, "acme", items);
    expect(result.removedIds).toEqual([B]);
    expect(result.quote?.lines.map((line) => line.productId)).toEqual([A, C]);
    expect(api.quote).toHaveBeenCalledTimes(2);
  });

  it("returns no quote when nothing is left", async () => {
    const api = fakeApi({ gone: [A, B, C] });
    const result = await quoteWithRecovery(api, "acme", items);
    expect(result).toEqual({ quote: null, removedIds: [A, B, C] });
  });

  it("never empties the cart because of a transient failure", async () => {
    const api = fakeApi({ gone: [B], transient: new ApiError(429, "http_error", "slow down", 7) });
    await expect(quoteWithRecovery(api, "acme", items)).rejects.toMatchObject({ status: 429, retryAfterSeconds: 7 });
    const down = fakeApi({});
    down.quote.mockRejectedValueOnce(new ApiError(0, "network", "offline"));
    await expect(quoteWithRecovery(down, "acme", items)).rejects.toMatchObject({ status: 0 });
  });

  it("surfaces a 400 that is not caused by a missing product", async () => {
    const api = fakeApi({});
    api.quote.mockRejectedValueOnce(new ApiError(400, "validation_error", "a cart can have at most 50 lines"));
    await expect(quoteWithRecovery(api, "acme", items)).rejects.toMatchObject({ status: 400 });
  });

  it("does nothing for an empty cart", async () => {
    const api = fakeApi({});
    expect(await quoteWithRecovery(api, "acme", [])).toEqual({ quote: null, removedIds: [] });
    expect(api.quote).not.toHaveBeenCalled();
  });
});
