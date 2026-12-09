// cart.ts: the cart lives in the browser as [{ productId, quantity }]. Prices only ever come from `quoteCart`.
import type { CartItem } from "./storefront-client";

const MAX_LINES = 50;
const MAX_QUANTITY = 1000;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked (private mode): the cart just will not persist
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore: same reason as above
  }
}

export function loadCart(slug: string): CartItem[] {
  try {
    const parsed: unknown = JSON.parse(read(`cart:${slug}`) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (line): line is CartItem => typeof line?.productId === "string" && Number.isInteger(line?.quantity) && line.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function saveCart(slug: string, items: CartItem[]): void {
  write(`cart:${slug}`, items.length > 0 ? JSON.stringify(items) : null);
}

export function addToCart(items: CartItem[], productId: string, quantity = 1): CartItem[] {
  const existing = items.find((line) => line.productId === productId);
  if (!existing) return items.length >= MAX_LINES ? items : [...items, { productId, quantity: Math.min(quantity, MAX_QUANTITY) }];
  return items.map((line) => (line.productId === productId ? { ...line, quantity: Math.min(line.quantity + quantity, MAX_QUANTITY) } : line));
}

/** A quantity of 0 (or less) removes the line. */
export function setQuantity(items: CartItem[], productId: string, quantity: number): CartItem[] {
  if (quantity <= 0) return items.filter((line) => line.productId !== productId);
  return items.map((line) => (line.productId === productId ? { ...line, quantity: Math.min(quantity, MAX_QUANTITY) } : line));
}

/** The order token is the buyer's only access to the order and is returned only by checkout: store it first. */
export function rememberOrderToken(slug: string, token: string): void {
  write(`order-token:${slug}`, token);
}

export function recallOrderToken(slug: string): string | null {
  return read(`order-token:${slug}`);
}
