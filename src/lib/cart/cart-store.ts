import { addToCart, cartReducer, parseStoredCart, serializeCart, type AddOutcome, type CartAction, type CartItem } from "./model";
import { browserStorage, safeGet, safeSet, type KeyValueStorage } from "./storage";

export const cartStorageKey = (slug: string): string => `sf:cart:${slug}`;

const EMPTY: CartItem[] = [];

export interface CartStore {
  getSnapshot(): CartItem[];
  getServerSnapshot(): CartItem[];
  subscribe(listener: () => void): () => void;
  dispatch(action: CartAction): void;
  add(productId: string, quantity?: number): AddOutcome;
}

/**
 * An external store (for `useSyncExternalStore`) over `localStorage`, keyed by store slug. It keeps working in
 * memory when storage is unavailable or full, and follows changes made in other tabs.
 */
export function createCartStore(slug: string, storage: KeyValueStorage | null): CartStore {
  const key = cartStorageKey(slug);
  const listeners = new Set<() => void>();
  let memoryOnly = storage === null;
  let memoryRaw: string | null = null;
  let cachedRaw: string | null | undefined;
  let cachedItems: CartItem[] = EMPTY;

  const readRaw = (): string | null => (memoryOnly ? memoryRaw : safeGet(storage, key));

  function getSnapshot(): CartItem[] {
    const raw = readRaw();
    if (raw === cachedRaw) return cachedItems;
    cachedRaw = raw;
    const parsed = parseStoredCart(raw);
    cachedItems = parsed.length === 0 ? EMPTY : parsed;
    return cachedItems;
  }

  function write(items: CartItem[]): void {
    const raw = items.length > 0 ? serializeCart(items) : null;
    if (!memoryOnly && !safeSet(storage, key, raw)) memoryOnly = true;
    if (memoryOnly) memoryRaw = raw;
    for (const listener of [...listeners]) listener();
  }

  function dispatch(action: CartAction): void {
    const current = getSnapshot();
    const next = cartReducer(current, action);
    if (next !== current) write(next);
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) for (const listener of [...listeners]) listener();
  };

  return {
    getSnapshot,
    getServerSnapshot: () => EMPTY,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
    dispatch,
    add(productId, quantity = 1) {
      const result = addToCart(getSnapshot(), productId, quantity);
      if (result.items !== getSnapshot()) write(result.items);
      return result.outcome;
    },
  };
}

const stores = new Map<string, CartStore>();

/** One shared store per slug in the browser (all components see the same cart). */
export function getCartStore(slug: string): CartStore {
  let store = stores.get(slug);
  if (!store) {
    store = createCartStore(slug, browserStorage("local"));
    stores.set(slug, store);
  }
  return store;
}
