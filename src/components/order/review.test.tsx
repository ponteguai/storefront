import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { createApiClient } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/messages";
import { ApiError } from "@/lib/api/client";
import { reviewFormSchema, type ReviewFormData } from "@/lib/api/schemas";
import { json, startFakeApi, type FakeApi } from "@/test/fake-api";
import { ReviewForm } from "./review-form";

const form = (changes: Partial<ReviewFormData> = {}): ReviewFormData => ({
  store: { name: "Acme", slug: "acme" },
  reference: "3F2A9C10",
  canReview: true,
  review: null,
  ...changes,
});
const save = () => Promise.resolve(form());

describe("reviewFormSchema", () => {
  it("parses the form and treats a missing review as none", () => {
    expect(reviewFormSchema.parse({ store: { name: "Acme", slug: "acme" }, reference: "AB12CD34", canReview: true }).review).toBeNull();
    expect(reviewFormSchema.parse({ store: { name: "Acme", slug: "acme" }, reference: "AB12CD34", canReview: true, review: { rating: 5, comment: null, updatedAt: "2026-12-20T12:00:00Z" } }).review).toEqual({
      rating: 5,
      comment: null,
      updatedAt: "2026-12-20T12:00:00Z",
    });
  });

  it("refuses a rating outside 1 to 5", () => {
    expect(() => reviewFormSchema.parse({ store: { name: "A", slug: "a" }, reference: "X", canReview: true, review: { rating: 6, comment: null, updatedAt: "x" } })).toThrow();
  });
});

describe("ReviewForm", () => {
  it("offers five labelled stars, an optional comment and the send button", () => {
    const html = renderToStaticMarkup(<ReviewForm form={form()} save={save} />);
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toContain('aria-label="1 estrela: Ruim"');
    expect(html).toContain('aria-label="5 estrelas: Excelente"');
    expect(html).toContain("Comentário");
    expect(html).toContain('maxLength="1000"');
    expect(html).toContain("Enviar avaliação");
    expect(html).not.toContain("Atualizar avaliação");
  });

  it("shows the earlier review checked and offers to update it", () => {
    const html = renderToStaticMarkup(<ReviewForm form={form({ review: { rating: 4, comment: "Chegou rápido!", updatedAt: "2026-12-20T12:00:00Z" } })} save={save} />);
    expect(html).toMatch(/<input[^>]*value="4"[^>]*checked=""|<input[^>]*checked=""[^>]*value="4"/);
    expect(html).toContain("Chegou rápido!");
    expect(html).toContain("Atualizar avaliação");
  });

  it("does not offer the form before the delivery", () => {
    const html = renderToStaticMarkup(<ReviewForm form={form({ canReview: false })} save={save} />);
    expect(html).toContain("depois que ele for entregue");
    expect(html).not.toContain('type="radio"');
  });

  it("escapes what the buyer wrote earlier", () => {
    const html = renderToStaticMarkup(<ReviewForm form={form({ review: { rating: 3, comment: '<img src=x onerror="alert(1)">', updatedAt: "x" } })} save={save} />);
    expect(html).not.toContain("<img");
  });
});

describe("review API calls", () => {
  let api: FakeApi | null = null;
  afterEach(async () => {
    await api?.close();
    api = null;
  });
  const body = { store: { name: "Acme", slug: "acme" }, reference: "3F2A9C10", canReview: true, review: { rating: 5, comment: "Ótimo", updatedAt: "2026-12-20T12:00:00Z" } };

  it("reads and sends the review by tracking token and by review code", async () => {
    api = await startFakeApi((_req, res) => json(res, 200, body));
    const client = createApiClient({ baseUrl: api.url });
    const code = `3f2a9c10-1d2b-4c3d-8e9f-0a1b2c3d4e5f.${"A".repeat(22)}`;
    expect((await client.getOrderReview("tok")).review?.rating).toBe(5);
    await client.rateOrder("tok", { rating: 5, comment: "Ótimo" });
    expect((await client.getReviewByCode(code)).reference).toBe("3F2A9C10");
    await client.rateByCode(code, { rating: 4, comment: null });
    expect(api.requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      "GET /v1/public/orders/tok/review",
      "POST /v1/public/orders/tok/review",
      `GET /v1/public/reviews/${code}`,
      `POST /v1/public/reviews/${code}`,
    ]);
    expect(JSON.parse(api.requests[1]!.body ?? "{}")).toEqual({ rating: 5, comment: "Ótimo" });
    expect(JSON.parse(api.requests[3]!.body ?? "{}")).toEqual({ rating: 4, comment: null });
  });

  it("says what went wrong in Portuguese: not delivered yet, bad input, unknown link", () => {
    expect(describeApiError(new ApiError(422, "business_rule_violation", "x"), "review")).toMatch(/depois que ele for entregue/);
    expect(describeApiError(new ApiError(400, "validation_error", "x"), "review")).toMatch(/1 a 5 estrelas/);
    expect(describeApiError(new ApiError(404, "not_found", "x"), "review")).toBe("Pedido não encontrado.");
  });
});
