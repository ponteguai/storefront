export const MAX_CART_LINES = 50;
export const MAX_QUANTITY = 1000;

export interface CartItem {
  productId: string;
  quantity: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isProductId = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value);

export const clampQuantity = (value: number): number => {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(value)));
};

/**
 * Reads whatever is in storage and returns a valid cart: corrupt JSON, wrong shapes, bad ids and duplicate
 * lines are repaired or dropped; quantities are clamped to 1..1000 and the cart to 50 lines.
 */
export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const quantities = new Map<string, number>();
  for (const entry of parsed) {
    if (typeof entry !== "object" || entry === null) continue;
    const { productId, quantity } = entry as Record<string, unknown>;
    if (!isProductId(productId) || typeof quantity !== "number" || !Number.isFinite(quantity) || quantity < 1) continue;
    const id = productId.toLowerCase();
    if (!quantities.has(id) && quantities.size >= MAX_CART_LINES) continue;
    quantities.set(id, clampQuantity((quantities.get(id) ?? 0) + Math.trunc(quantity)));
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
}

export const serializeCart = (items: CartItem[]): string => JSON.stringify(items);

export type CartAction =
  | { type: "add"; productId: string; quantity?: number }
  | { type: "setQuantity"; productId: string; quantity: number }
  | { type: "remove"; productId: string }
  | { type: "removeMany"; productIds: string[] }
  | { type: "clear" };

export type AddOutcome = "added" | "capped" | "cart_full" | "invalid";

/** Adds to a line (creating it); reports whether the cart limits kicked in. */
export function addToCart(items: CartItem[], productId: string, quantity = 1): { items: CartItem[]; outcome: AddOutcome } {
  if (!isProductId(productId) || !Number.isFinite(quantity) || quantity < 1) return { items, outcome: "invalid" };
  const id = productId.toLowerCase();
  const existing = items.find((item) => item.productId === id);
  if (!existing) {
    if (items.length >= MAX_CART_LINES) return { items, outcome: "cart_full" };
    const next = clampQuantity(quantity);
    return { items: [...items, { productId: id, quantity: next }], outcome: Math.trunc(quantity) > MAX_QUANTITY ? "capped" : "added" };
  }
  const wanted = existing.quantity + Math.trunc(quantity);
  const next = clampQuantity(wanted);
  return {
    items: items.map((item) => (item === existing ? { ...item, quantity: next } : item)),
    outcome: wanted > MAX_QUANTITY ? "capped" : "added",
  };
}

export function cartReducer(items: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case "add":
      return addToCart(items, action.productId, action.quantity ?? 1).items;
    case "setQuantity": {
      const id = action.productId.toLowerCase();
      const target = items.find((item) => item.productId === id);
      const quantity = clampQuantity(action.quantity);
      if (!target || target.quantity === quantity) return items;
      return items.map((item) => (item === target ? { ...item, quantity } : item));
    }
    case "remove": {
      const id = action.productId.toLowerCase();
      return items.some((item) => item.productId === id) ? items.filter((item) => item.productId !== id) : items;
    }
    case "removeMany": {
      const ids = new Set(action.productIds.map((id) => id.toLowerCase()));
      return items.some((item) => ids.has(item.productId)) ? items.filter((item) => !ids.has(item.productId)) : items;
    }
    case "clear":
      return items.length === 0 ? items : [];
  }
}

export const cartCount = (items: CartItem[]): number => items.reduce((sum, item) => sum + item.quantity, 0);
