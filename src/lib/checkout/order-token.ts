import { safeGet, safeSet, type KeyValueStorage } from "@/lib/cart/storage";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const isWellFormedOrderToken = (value: unknown): value is string => typeof value === "string" && TOKEN_RE.test(value);

export const orderTokenKey = (slug: string): string => `sf:order:${slug}`;

/** The token is the buyer's only access to the order: remember it the moment checkout succeeds. */
export function rememberOrderToken(storage: KeyValueStorage | null, slug: string, token: string): boolean {
  return isWellFormedOrderToken(token) && safeSet(storage, orderTokenKey(slug), token);
}

export function recallOrderToken(storage: KeyValueStorage | null, slug: string): string | null {
  const value = safeGet(storage, orderTokenKey(slug));
  return isWellFormedOrderToken(value) ? value : null;
}
