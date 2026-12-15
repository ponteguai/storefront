import type { z } from "zod";
import type { StoreTheme } from "@/lib/theme/schema";
import {
  checkoutResultSchema,
  errorBodySchema,
  paymentLinkSchema,
  postalCodeAddressSchema,
  productListSchema,
  productSchema,
  publicOrderSchema,
  quoteSchema,
  reviewFormSchema,
  storeProfileSchema,
  themePreviewSchema,
  type CartLineInput,
  type CheckoutInput,
  type CheckoutResult,
  type PostalCodeAddress,
  type Product,
  type PublicOrder,
  type Quote,
  type ReviewFormData,
  type StoreProfile,
} from "./schemas";

/**
 * `status` 0 means the request never got an answer (`code`: `network`, `timeout` or `aborted`);
 * `invalid_response` means the API answered something that does not match the contract.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get isRetryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

export interface ApiClientOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Extra `RequestInit` for every call (e.g. `credentials: "omit"` in the browser). */
  defaults?: RequestInit;
  /** Headers added to every call (server only: the constant `X-Frontend-Token`). A call's own `headers` win. */
  headers?: Record<string, string>;
}

export interface CallOptions {
  signal?: AbortSignal;
  /** Opt out of every cache (previews must never be cached). */
  cache?: RequestCache;
  /** Extra request headers (server-side only: the trusted-frontend pair; see `trusted-headers.ts`). */
  headers?: Record<string, string>;
  /** Next.js fetch cache options for server-side rendering (`revalidate`, `tags`). */
  next?: { revalidate?: number | false; tags?: string[] };
}

interface RequestSpec<S extends z.ZodType> {
  method?: "GET" | "POST";
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  schema: S;
  options?: CallOptions;
}

export interface ProductPage {
  items: Product[];
  /** Products matching `q`, ignoring paging (`X-Total-Count`); null when the header is missing or malformed. */
  total: number | null;
}

/** `X-Total-Count`: a non-negative safe integer, otherwise null (callers fall back to "is there a next page?"). */
export function parseTotalCount(value: string | null | undefined): number | null {
  if (value === null || value === undefined || !/^\s*\d{1,15}\s*$/.test(value)) return null;
  const total = Number(value);
  return Number.isSafeInteger(total) ? total : null;
}

export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(Math.ceil(seconds), 3600);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.min(Math.max(Math.ceil((date - Date.now()) / 1000), 0), 3600);
}

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const timeoutMs = options.timeoutMs ?? 10_000;

  async function requestFull<S extends z.ZodType>(spec: RequestSpec<S>): Promise<{ data: z.output<S>; headers: Headers }> {
    const controller = new AbortController();
    const external = spec.options?.signal;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onExternalAbort = () => controller.abort();
    if (external?.aborted) controller.abort();
    else external?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      let response: Response;
      try {
        response = await doFetch(baseUrl + spec.path, {
          ...options.defaults,
          method: spec.method ?? "GET",
          headers: {
            accept: "application/json",
            ...options.headers,
            ...(spec.body !== undefined ? { "content-type": "application/json" } : {}),
            ...spec.headers,
            ...spec.options?.headers,
          },
          body: spec.body !== undefined ? JSON.stringify(spec.body) : undefined,
          signal: controller.signal,
          ...(spec.options?.next ? { next: spec.options.next } : {}),
          ...(spec.options?.cache ? { cache: spec.options.cache } : {}),
        });
      } catch {
        if (external?.aborted) throw new ApiError(0, "aborted", "Requisição cancelada.");
        if (timedOut) throw new ApiError(0, "timeout", "A API demorou demais para responder.");
        throw new ApiError(0, "network", "Não foi possível conectar à API.");
      }

      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = errorBodySchema.safeParse(data);
        throw new ApiError(
          response.status,
          (parsed.success && parsed.data.error.code) || "http_error",
          (parsed.success && parsed.data.error.message) || `HTTP ${response.status}`,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }
      const result = spec.schema.safeParse(data);
      if (!result.success) throw new ApiError(response.status, "invalid_response", "Resposta inesperada da API.");
      return { data: result.data, headers: response.headers };
    } finally {
      clearTimeout(timer);
      external?.removeEventListener("abort", onExternalAbort);
    }
  }

  async function request<S extends z.ZodType>(spec: RequestSpec<S>): Promise<z.output<S>> {
    return (await requestFull(spec)).data;
  }

  const store = (slug: string) => `/v1/public/stores/${encodeURIComponent(slug)}`;

  return {
    getStore: (slug: string, call?: CallOptions): Promise<StoreProfile> =>
      request({ path: store(slug), schema: storeProfileSchema, options: call }),

    getThemePreview: (slug: string, token: string, call?: CallOptions): Promise<StoreTheme | null> =>
      request({
        path: `${store(slug)}/theme-preview?token=${encodeURIComponent(token)}`,
        schema: themePreviewSchema,
        options: { cache: "no-store", ...call },
      }).then((result) => result.theme),

    listProducts: async (
      slug: string,
      query: { q?: string; limit?: number; offset?: number } = {},
      call?: CallOptions,
    ): Promise<ProductPage> => {
      const params = new URLSearchParams();
      if (query.q) params.set("q", query.q);
      if (query.limit !== undefined) params.set("limit", String(query.limit));
      if (query.offset !== undefined) params.set("offset", String(query.offset));
      const qs = params.toString();
      const { data, headers } = await requestFull({ path: `${store(slug)}/products${qs ? `?${qs}` : ""}`, schema: productListSchema, options: call });
      // The body stays a plain array; the match count travels in a header that may be missing (older API, CORS)
      return { items: data, total: parseTotalCount(headers.get("x-total-count")) };
    },

    getProduct: (slug: string, productId: string, call?: CallOptions): Promise<Product> =>
      request({ path: `${store(slug)}/products/${encodeURIComponent(productId)}`, schema: productSchema, options: call }),

    quote: (slug: string, items: CartLineInput[], call?: CallOptions): Promise<Quote> =>
      request({ method: "POST", path: `${store(slug)}/quote`, body: { items }, schema: quoteSchema, options: call }),

    checkout: (slug: string, input: CheckoutInput, idempotencyKey: string, call?: CallOptions): Promise<CheckoutResult> =>
      request({
        method: "POST",
        path: `${store(slug)}/checkout`,
        body: input,
        headers: { "Idempotency-Key": idempotencyKey },
        schema: checkoutResultSchema,
        options: call,
      }),

    getOrder: (token: string, call?: CallOptions): Promise<PublicOrder> =>
      request({ path: `/v1/public/orders/${encodeURIComponent(token)}`, schema: publicOrderSchema, options: call }),

    /** Whether the order can be rated yet, and what the buyer already said (from the tracking token). */
    getOrderReview: (token: string, call?: CallOptions): Promise<ReviewFormData> =>
      request({ path: `/v1/public/orders/${encodeURIComponent(token)}/review`, schema: reviewFormSchema, options: call }),

    /** Rates an order (or replaces the earlier review). 422: not delivered yet. */
    rateOrder: (token: string, input: { rating: number; comment: string | null }, call?: CallOptions): Promise<ReviewFormData> =>
      request({ method: "POST", path: `/v1/public/orders/${encodeURIComponent(token)}/review`, body: input, schema: reviewFormSchema, options: call }),

    /** The same, from the code of a review link (`<store>/avaliar/<code>`). */
    getReviewByCode: (code: string, call?: CallOptions): Promise<ReviewFormData> =>
      request({ path: `/v1/public/reviews/${encodeURIComponent(code)}`, schema: reviewFormSchema, options: call }),

    rateByCode: (code: string, input: { rating: number; comment: string | null }, call?: CallOptions): Promise<ReviewFormData> =>
      request({ method: "POST", path: `/v1/public/reviews/${encodeURIComponent(code)}`, body: input, schema: reviewFormSchema, options: call }),

    /** Street, neighborhood, city and UF of a CEP (8 digits, hyphen optional). 404: unknown CEP; 503: CEP databases down. */
    lookupPostalCode: (postalCode: string, call?: CallOptions): Promise<PostalCodeAddress> =>
      request({ path: `/v1/public/postal-codes/${encodeURIComponent(postalCode)}`, schema: postalCodeAddressSchema, options: call }),

    createPaymentLink: (token: string, call?: CallOptions): Promise<{ checkoutUrl: string | null }> =>
      request({
        method: "POST",
        path: `/v1/public/orders/${encodeURIComponent(token)}/payment-link`,
        body: {},
        schema: paymentLinkSchema,
        options: call,
      }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
