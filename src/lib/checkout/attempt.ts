import type { CheckoutInput } from "@/lib/api/schemas";
import { safeGet, safeSet, type KeyValueStorage } from "@/lib/cart/storage";

export const attemptStorageKey = (slug: string): string => `sf:attempt:${slug}`;

/** Order-insensitive description of everything the server would turn into an order. */
export function checkoutFingerprint(input: CheckoutInput): string {
  const items = [...input.items].sort((a, b) => a.productId.localeCompare(b.productId)).map((item) => [item.productId, item.quantity]);
  const address = input.shippingAddress
    ? [
        input.shippingAddress.recipientName.trim(),
        input.shippingAddress.postalCode.replace(/\D/g, ""),
        input.shippingAddress.street.trim(),
        input.shippingAddress.number.trim(),
        input.shippingAddress.complement?.trim() ?? "",
        input.shippingAddress.neighborhood.trim(),
        input.shippingAddress.city.trim(),
        input.shippingAddress.state.trim().toUpperCase(),
      ]
    : null;
  const payload = JSON.stringify([items, input.customer.name.trim(), input.customer.email?.trim().toLowerCase() ?? "", input.customer.phone?.trim() ?? "", input.notes?.trim() ?? "", address]);
  return cyrb53(payload);
}

/** Small non-cryptographic hash: enough to tell "same payload" from "changed payload" without storing the buyer's data. */
function cyrb53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

interface StoredAttempt {
  key: string;
  fingerprint: string;
}

/**
 * Idempotency-Key lifecycle. The platform answers a repeated key with the ORIGINAL order, whatever the new body
 * says, so a key is only reused while the payload is identical (a retry after a timeout or 429, even after a
 * reload: it lives in sessionStorage). Any change (cart, contact data, notes) gets a fresh key, and a finished
 * checkout discards it.
 */
export class CheckoutAttempt {
  private memory: StoredAttempt | null = null;

  constructor(
    private readonly slug: string,
    private readonly storage: KeyValueStorage | null,
    private readonly newKey: () => string = () => crypto.randomUUID(),
  ) {}

  keyFor(input: CheckoutInput): string {
    const fingerprint = checkoutFingerprint(input);
    const current = this.read();
    if (current && current.fingerprint === fingerprint) return current.key;
    const next: StoredAttempt = { key: this.newKey(), fingerprint };
    this.memory = next;
    safeSet(this.storage, attemptStorageKey(this.slug), JSON.stringify(next));
    return next.key;
  }

  /** Call after a successful checkout: the next purchase must never reuse this key. */
  reset(): void {
    this.memory = null;
    safeSet(this.storage, attemptStorageKey(this.slug), null);
  }

  private read(): StoredAttempt | null {
    if (this.memory) return this.memory;
    const raw = safeGet(this.storage, attemptStorageKey(this.slug));
    if (!raw) return null;
    try {
      const value: unknown = JSON.parse(raw);
      if (typeof value === "object" && value !== null) {
        const { key, fingerprint } = value as Record<string, unknown>;
        if (typeof key === "string" && key.length >= 8 && key.length <= 100 && typeof fingerprint === "string") return { key, fingerprint };
      }
    } catch {
      // corrupt entry: treated as absent
    }
    return null;
  }
}
