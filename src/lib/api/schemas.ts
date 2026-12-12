import { z } from "zod";
import { parseStoreTheme } from "@/lib/theme/schema";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Only absolute https URLs are used for images and logos (tenant-provided: never `javascript:`/`data:`/`http:`). */
export function httpsUrlOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Payment links: https, or http only for local development gateways. */
export function httpUrlOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const hexOrNull = (value: string | null | undefined): string | null => (value && HEX_RE.test(value) ? value.toLowerCase() : null);

const nullableString = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

/** Older API versions have no test-mode flags: anything but a literal `true` (missing, null, "true", 1) means false. */
const flag = z.unknown().optional().transform((value) => value === true);
/** Older API versions have no `onlinePayments`: only a literal `false` turns online payment off (absent = true, as before). */
const onlineFlag = z.unknown().optional().transform((value) => value !== false);

export const storefrontSchema = z.object({
  slug: z.string(),
  name: z.string(),
  mode: z.enum(["custom_domain", "path"]),
  customDomain: nullableString,
  redirectToSlug: nullableString,
  /** The store has its own frontend: it is not rendered here, visitors are pointed to this address. Older APIs: null. */
  externalFrontendUrl: nullableString.transform(httpsUrlOrNull),
});
export type ResolvedStore = z.infer<typeof storefrontSchema>;

export const storeProfileSchema = z.object({
  slug: z.string(),
  name: z.string(),
  description: nullableString,
  logoUrl: nullableString.transform(httpsUrlOrNull),
  primaryColor: nullableString.transform(hexOrNull),
  contactEmail: nullableString,
  contactPhone: nullableString,
  customDomain: nullableString,
  redirectToSlug: nullableString,
  /** null = the default look derived from `primaryColor`; an unusable theme is also null. */
  theme: z.unknown().optional().transform((value) => parseStoreTheme(value)),
  /** The store's gateway uses a sandbox key: orders placed now are test orders. The profile is cached up to 60 s. */
  testMode: flag,
  /** The store has a payment gateway. False: orders are placed without paying and the store arranges the payment. */
  onlinePayments: onlineFlag,
});
export type StoreProfile = z.infer<typeof storeProfileSchema>;

export const themePreviewSchema = z.object({ theme: z.unknown().optional().transform((value) => parseStoreTheme(value)) });

export const productSchema = z.object({
  id: z.string(),
  sku: z.string().default(""),
  name: z.string(),
  description: nullableString,
  imageUrls: z
    .array(z.string())
    .default([])
    .transform((urls) => urls.flatMap((url) => httpsUrlOrNull(url) ?? [])),
  priceCents: z.number().int().nonnegative(),
  currency: z.string().default("BRL"),
});
export type Product = z.infer<typeof productSchema>;
export const productListSchema = z.array(productSchema);

export const quoteSchema = z.object({
  lines: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unitPriceCents: z.number().int(),
      lineTotalCents: z.number().int(),
    }),
  ),
  totalCents: z.number().int(),
  currency: z.string().default("BRL"),
});
export type Quote = z.infer<typeof quoteSchema>;

const orderItemSchema = z.object({
  description: z.string(),
  quantity: z.number().int(),
  unitPriceCents: z.number().int(),
});

export const checkoutResultSchema = z.object({
  reference: z.string(),
  token: z.string(),
  status: z.string(),
  isTest: flag,
  totalCents: z.number().int(),
  items: z.array(orderItemSchema),
  checkoutUrl: nullableString.transform(httpUrlOrNull),
  paymentIssue: nullableString,
  onlinePayments: onlineFlag,
});
export type CheckoutResult = z.infer<typeof checkoutResultSchema>;

export const shippingAddressSchema = z.object({
  recipientName: z.string(),
  postalCode: z.string(),
  street: z.string(),
  number: z.string(),
  complement: nullableString,
  neighborhood: z.string(),
  city: z.string(),
  state: z.string(),
});
export type ShippingAddress = z.infer<typeof shippingAddressSchema>;

export const shipmentEventSchema = z.object({
  occurredAt: z.string(),
  status: nullableString,
  description: z.string(),
  location: nullableString,
});

export interface Refund {
  status: "pending" | "partial" | "full";
  /** Already returned to the buyer. */
  refundedCents: number;
  /** Requested, waiting for the payment gateway. */
  pendingCents: number;
}

const cents = (value: unknown): number => (typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0);

/**
 * `refund` of the public order. Null when nothing was refunded or is being refunded, and for anything unusable.
 * Amounts are clamped to non-negative integers; an unknown status is derived from the amounts instead of failing.
 */
export function parseRefund(value: unknown): Refund | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const refundedCents = cents(raw.refundedCents);
  const pendingCents = cents(raw.pendingCents);
  if (refundedCents === 0 && pendingCents === 0 && raw.status !== "full") return null;
  const status = raw.status === "pending" || raw.status === "partial" || raw.status === "full" ? raw.status : refundedCents === 0 ? "pending" : "partial";
  return { status, refundedCents, pendingCents };
}

export const publicOrderSchema = z.object({
  reference: z.string(),
  status: z.string(),
  /** A test order stays a test order even if the store has since gone live. */
  isTest: flag,
  /** Whether the store takes payments online now (not when the order was placed). */
  onlinePayments: onlineFlag,
  totalCents: z.number().int(),
  createdAt: z.string(),
  store: z.object({ name: z.string(), slug: z.string() }),
  shippingAddress: shippingAddressSchema.nullish().transform((value) => value ?? null),
  items: z.array(orderItemSchema),
  shipments: z.array(
    z.object({
      status: z.string(),
      carrier: nullableString,
      trackingCode: nullableString,
      // The carrier's tracking page (third-party link): https only, never `javascript:`/`data:`/credentials
      trackingUrl: nullableString.transform(httpsUrlOrNull),
      estimatedDeliveryDate: nullableString,
      items: z.array(z.object({ description: z.string(), quantity: z.number().int() })),
      // Older API versions have no events: missing means "none". A malformed event is dropped, never the whole order
      events: z
        .array(z.unknown())
        .nullish()
        .transform((list) =>
          (list ?? []).flatMap((entry) => {
            const parsed = shipmentEventSchema.safeParse(entry);
            return parsed.success ? [parsed.data] : [];
          }),
        ),
    }),
  ),
  payment: z
    .object({ status: z.string(), checkoutUrl: nullableString.transform(httpUrlOrNull) })
    .nullish()
    .transform((value) => value ?? null),
  // Older API versions have no refund: missing means "nothing refunded"
  refund: z.unknown().optional().transform((value) => parseRefund(value)),
});
export type PublicOrder = z.infer<typeof publicOrderSchema>;
export type ShipmentEvent = z.infer<typeof shipmentEventSchema>;

export const paymentLinkSchema = z.object({ checkoutUrl: nullableString.transform(httpUrlOrNull) });

/** `GET /v1/public/postal-codes/{postalCode}`: prefill for the address form. Blank strings count as missing. */
export const postalCodeAddressSchema = z.object({
  postalCode: z.string(),
  street: nullableString.transform((value) => value?.trim() || null),
  neighborhood: nullableString.transform((value) => value?.trim() || null),
  city: z.string().transform((value) => value.trim()),
  state: z.string().transform((value) => value.trim().toUpperCase()),
});
export type PostalCodeAddress = z.infer<typeof postalCodeAddressSchema>;

export const errorBodySchema = z.object({
  error: z.object({ code: z.string().optional(), message: z.string().optional() }),
});

export interface CartLineInput {
  productId: string;
  quantity: number;
}

export interface CheckoutInput {
  items: CartLineInput[];
  customer: { name: string; email?: string; phone?: string };
  notes?: string;
  /** Omitted for pickup. */
  shippingAddress?: ShippingAddressInput;
}

export interface ShippingAddressInput {
  recipientName: string;
  /** 8 digits */
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  /** UF */
  state: string;
}
