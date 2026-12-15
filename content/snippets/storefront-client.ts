// storefront-client.ts: a dependency-free, typed client for ONE store of the Ponteguai public API.
// Works in browsers, Node 18+ and edge runtimes (it only needs `fetch`). Money is always an integer in centavos of BRL.

export type OrderStatus = "pending_payment" | "paid" | "in_fulfillment" | "completed" | "cancelled";

export interface Storefront {
  slug: string;
  name: string;
  mode: "custom_domain" | "path";
  customDomain: string | null;
  redirectToSlug: string | null;
  /** The store has its own frontend (its main address): do not render the store, point visitors to this address. */
  externalFrontendUrl: string | null;
}

export interface StoreTheme {
  version: 1;
  palette: {
    primary: string | null;
    accent: string | null;
    background: string | null;
    surface: string | null;
    text: string | null;
    muted: string | null;
  };
  fontPair: "modern-sans" | "classic-serif" | "humanist" | "rounded" | "elegant" | "tech";
  radius: "none" | "sm" | "md" | "lg" | "full";
  density: "compact" | "comfortable" | "spacious";
  layout: {
    header: "left" | "centered" | "minimal";
    hero: "none" | "banner" | "split" | "centered";
    grid: "grid-2" | "grid-3" | "grid-4" | "list";
    card: "flat" | "bordered" | "shadow" | "overlay";
    footer: "simple" | "columns";
  };
  hero: { headline: string; subheadline: string | null; ctaLabel: string };
  sections: ("featured" | "about" | "benefits" | "contact")[];
  about: string | null;
  benefits: { title: string; text: string }[];
}

export interface StoreProfile {
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  customDomain: string | null;
  redirectToSlug: string | null;
  /** The store has its own frontend (its main address): do not render the store, point visitors to this address. */
  externalFrontendUrl: string | null;
  theme: StoreTheme | null;
  /** Home banners showing now, in display order (zero to six): show them before the products. Each is a picture for wide screens and an optional one for phones, with optional text and button over it, and an optional link (an https address, or a page of the store such as "/perfumes"). */
  banners: StoreBanner[];
  /** The store's payment gateway uses a sandbox key: orders placed now are TEST orders. Show a notice and do not index the store. */
  testMode: boolean;
  /** False: the store has no payment gateway. Label the button "Fazer pedido" and never offer a payment link. Older APIs omit it: treat missing as true. */
  onlinePayments: boolean;
}

export interface StoreBanner {
  id: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  alt: string;
  title: string | null;
  text: string | null;
  ctaLabel: string | null;
  link: string | null;
  tone: "dark" | "light";
  position: "left" | "right";
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  /** As written by the store owner; null when not set. Older API versions omit it: treat a missing value as null. */
  brand: string | null;
  /** Lowercase labels (e.g. "masculino"), possibly empty. Older API versions omit it: treat a missing value as []. */
  tags: string[];
  imageUrls: string[];
  priceCents: number;
  currency: "BRL";
}

/** Brands and tags of the published products, most used first. Pass a `name` back as `brand` or `tags` to listProducts. */
export interface Facets {
  brands: { name: string; productCount: number }[];
  tags: { name: string; productCount: number }[];
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface Quote {
  lines: { productId: string; name: string; quantity: number; unitPriceCents: number; lineTotalCents: number }[];
  totalCents: number;
  currency: "BRL";
}

export interface ShippingAddress {
  recipientName: string;
  postalCode: string;
  street: string;
  number: string;
  complement?: string | null;
  neighborhood: string;
  city: string;
  state: string;
}

/** Prefill for the address form. `street` and `neighborhood` are null for CEPs that cover a whole city. */
export interface PostalCodeAddress {
  /** Formatted as 00000-000. */
  postalCode: string;
  street: string | null;
  neighborhood: string | null;
  city: string;
  /** UF, e.g. "PR". */
  state: string;
}

export interface CheckoutRequest {
  items: CartItem[];
  customer: { name: string; email?: string; phone?: string };
  notes?: string;
  shippingAddress?: ShippingAddress;
}

export interface CheckoutResult {
  reference: string;
  token: string;
  status: OrderStatus;
  totalCents: number;
  items: { description: string; quantity: number; unitPriceCents: number }[];
  checkoutUrl: string | null;
  paymentIssue: "not_available" | "gateway_error" | null;
  /** A test order (the store is in test mode): no real payment is charged. Say so in the confirmation. */
  isTest: boolean;
  /** False: no payment step; the order is under review and the store will get in touch to arrange the payment. */
  onlinePayments: boolean;
}

export type PaymentStatus = "pending" | "paid" | "failed" | "canceled" | "refunded" | "partially_refunded";
export type ShipmentStatus = "pending" | "posted" | "in_transit" | "delivered" | "failed";

/** One line of a shipment timeline (newest first in `shipments[].events`). `status` is null for a plain note. */
export interface ShipmentEvent {
  occurredAt: string;
  status: ShipmentStatus | "cancelled" | null;
  description: string;
  location: string | null;
}

/** Money returned to the buyer. `pending`: requested, the payment gateway has not confirmed it yet. */
export interface RefundSummary {
  status: "pending" | "partial" | "full";
  refundedCents: number;
  pendingCents: number;
}

export interface ReviewRequest {
  /** Stars, a whole number from 1 to 5 */
  rating: number;
  /** Plain text up to 1000 characters; blank or null means no comment */
  comment?: string | null;
}

export interface ReviewForm {
  store: { name: string; slug: string };
  reference: string;
  /** False until something was delivered (and always for a cancelled order) */
  canReview: boolean;
  review: { rating: number; comment: string | null; updatedAt: string } | null;
}

export interface PublicOrder {
  reference: string;
  status: OrderStatus;
  totalCents: number;
  createdAt: string;
  store: { name: string; slug: string };
  shippingAddress: ShippingAddress | null;
  items: { description: string; quantity: number; unitPriceCents: number }[];
  shipments: {
    status: ShipmentStatus;
    carrier: string | null;
    trackingCode: string | null;
    /** The carrier's own tracking page for the code; null when the carrier has no deep link. */
    trackingUrl: string | null;
    estimatedDeliveryDate: string | null;
    items: { description: string; quantity: number }[];
    events: ShipmentEvent[];
  }[];
  payment: { status: PaymentStatus; checkoutUrl: string | null } | null;
  refund: RefundSummary | null;
  /** Placed while the store was in test mode: show a visible "test order" notice on the tracking page. */
  isTest: boolean;
  /** The store has a payment gateway now. False with `pending_payment`: show "under review, the store will get in touch"; no pay button. */
  onlinePayments: boolean;
}

export interface ProductPage {
  items: Product[];
  /** The X-Total-Count header: products matching the search and filters, ignoring limit and offset. Null when the header is not readable. */
  total: number | null;
}

/** Thrown for every failure. status 0 means the request never got an answer (offline, blocked by CORS, DNS...). */
export class StorefrontError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    /** Seconds from the Retry-After header of a 429 (or a 503 from a failing limiter store). */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "StorefrontError";
  }
}

export interface StorefrontClientOptions {
  /** Public API origin, e.g. https://api.example.com (no trailing slash needed). */
  baseUrl: string;
  /** The store slug. */
  slug: string;
  /** Custom fetch (tests, Next.js `fetch` wrappers...). Defaults to the global one. */
  fetch?: typeof fetch;
}

export function createStorefrontClient({ baseUrl, slug, fetch: fetchImpl }: StorefrontClientOptions) {
  const origin = baseUrl.replace(/\/+$/, "");
  const store = `/v1/public/stores/${encodeURIComponent(slug)}`;

  async function request<T>(
    path: string,
    init: { method?: "GET" | "POST"; body?: unknown; headers?: Record<string, string> } = {},
  ): Promise<{ data: T; headers: Headers }> {
    let response: Response;
    try {
      response = await (fetchImpl ?? fetch)(origin + path, {
        method: init.method ?? "GET",
        headers: {
          accept: "application/json",
          ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
          ...init.headers,
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
    } catch {
      throw new StorefrontError(0, "network_error", "Could not reach the store API.");
    }
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string; requestId?: string } } | null)?.error;
      const retryAfter = Number(response.headers.get("Retry-After"));
      throw new StorefrontError(
        response.status,
        error?.code ?? "http_error",
        error?.message ?? `Request failed with status ${response.status}`,
        error?.requestId ?? response.headers.get("X-Request-Id") ?? undefined,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      );
    }
    return { data: payload as T, headers: response.headers };
  }

  return {
    /** Which store answers for a slug, or for the visitor's host (custom domains; other names under the platform domain are 404). */
    async resolveStore(query: { slug: string } | { host: string }): Promise<Storefront> {
      const params = new URLSearchParams(query);
      return (await request<Storefront>(`/v1/public/resolve?${params}`)).data;
    },

    async getStore(): Promise<StoreProfile> {
      return (await request<StoreProfile>(store)).data;
    },

    /** `q` matches name or brand; `brand` is the whole brand (case-insensitive); every tag in `tags` must match (at most 5). */
    async listProducts(options: { q?: string; brand?: string; tags?: string[]; limit?: number; offset?: number } = {}): Promise<ProductPage> {
      const params = new URLSearchParams();
      if (options.q) params.set("q", options.q);
      if (options.brand) params.set("brand", options.brand);
      for (const tag of options.tags ?? []) params.append("tag", tag);
      if (options.limit !== undefined) params.set("limit", String(options.limit));
      if (options.offset !== undefined) params.set("offset", String(options.offset));
      const query = params.size > 0 ? `?${params}` : "";
      const { data, headers } = await request<Product[]>(`${store}/products${query}`);
      const total = headers.get("X-Total-Count");
      return { items: data, total: total !== null && /^\d+$/.test(total) ? Number(total) : null };
    },

    /** Brands and tags of the published products, with counts: brand pages and filters. Cacheable for 60 seconds. */
    async getFacets(): Promise<Facets> {
      return (await request<Facets>(`${store}/facets`)).data;
    },

    async getProduct(productId: string): Promise<Product> {
      return (await request<Product>(`${store}/products/${encodeURIComponent(productId)}`)).data;
    },

    /** Prices a cart on the server. No side effects: call it whenever the cart changes. */
    async quoteCart(items: CartItem[]): Promise<Quote> {
      return (await request<Quote>(`${store}/quote`, { method: "POST", body: { items } })).data;
    },

    /**
     * Street, neighborhood, city and state of a CEP (8 digits, hyphen optional), to prefill the shipping address.
     * Not tied to the store. 404 (unknown CEP) and 503 (CEP databases down): leave the form for manual input.
     */
    async lookupPostalCode(postalCode: string): Promise<PostalCodeAddress> {
      return (await request<PostalCodeAddress>(`/v1/public/postal-codes/${encodeURIComponent(postalCode)}`)).data;
    },

    /**
     * Places the order. Create ONE idempotency key per attempt of the same cart and reuse it when retrying, so a
     * double click or a network retry returns the same order. Use a new key when the cart or the buyer's data change.
     */
    async checkout(input: CheckoutRequest, idempotencyKey: string = crypto.randomUUID()): Promise<CheckoutResult> {
      return (await request<CheckoutResult>(`${store}/checkout`, { method: "POST", body: input, headers: { "Idempotency-Key": idempotencyKey } })).data;
    },

    async getOrder(token: string): Promise<PublicOrder> {
      return (await request<PublicOrder>(`/v1/public/orders/${encodeURIComponent(token)}`)).data;
    },

    /** New (or renewed) payment link of an order that is still waiting for payment. */
    async createPaymentLink(token: string, options: { acceptedMethods?: ("credit_card" | "pix" | "boleto")[]; maxInstallments?: number } = {}): Promise<string | null> {
      const { data } = await request<{ checkoutUrl: string | null }>(`/v1/public/orders/${encodeURIComponent(token)}/payment-link`, {
        method: "POST",
        body: options,
      });
      return data.checkoutUrl;
    },

    /** Whether the order can be rated yet (it was delivered) and what the buyer already said. */
    async getOrderReview(token: string): Promise<ReviewForm> {
      return (await request<ReviewForm>(`/v1/public/orders/${encodeURIComponent(token)}/review`)).data;
    },

    /** Rates the order, or replaces the earlier review (one per order). 422: not delivered yet. */
    async rateOrder(token: string, input: ReviewRequest): Promise<ReviewForm> {
      return (await request<ReviewForm>(`/v1/public/orders/${encodeURIComponent(token)}/review`, { method: "POST", body: input })).data;
    },

    /** The same, from the code of the review link the store sends after delivery: `<store address>/avaliar/<code>`. */
    async getReviewByCode(code: string): Promise<ReviewForm> {
      return (await request<ReviewForm>(`/v1/public/reviews/${encodeURIComponent(code)}`)).data;
    },

    async rateByCode(code: string, input: ReviewRequest): Promise<ReviewForm> {
      return (await request<ReviewForm>(`/v1/public/reviews/${encodeURIComponent(code)}`, { method: "POST", body: input })).data;
    },
  };
}

export type StorefrontClient = ReturnType<typeof createStorefrontClient>;

export const formatBRL = (cents: number): string => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
