import { describe, expect, it } from "vitest";
import { MAX_CART_LINES, MAX_QUANTITY, addToCart, cartCount, cartReducer, parseStoredCart, type CartItem } from "./model";
import { createCartStore, cartStorageKey } from "./cart-store";
import { memoryStorage, type KeyValueStorage } from "./storage";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("parseStoredCart", () => {
  it("returns an empty cart for missing or corrupt storage", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("")).toEqual([]);
    expect(parseStoredCart("{not json")).toEqual([]);
    expect(parseStoredCart('{"productId":"x"}')).toEqual([]);
    expect(parseStoredCart("null")).toEqual([]);
  });

  it("drops invalid lines and keeps valid ones", () => {
    const raw = JSON.stringify([
      { productId: A, quantity: 2 },
      { productId: "not-a-uuid", quantity: 1 },
      { productId: B, quantity: 0 },
      { productId: B, quantity: -3 },
      { productId: B, quantity: "2" },
      { productId: B, quantity: null },
      null,
      42,
      "text",
    ]);
    expect(parseStoredCart(raw)).toEqual([{ productId: A, quantity: 2 }]);
  });

  it("merges duplicates, clamps quantities and truncates decimals", () => {
    const raw = JSON.stringify([
      { productId: A.toUpperCase(), quantity: 3 },
      { productId: A, quantity: 4.9 },
      { productId: B, quantity: 5000 },
    ]);
    expect(parseStoredCart(raw)).toEqual([
      { productId: A, quantity: 7 },
      { productId: B, quantity: MAX_QUANTITY },
    ]);
  });

  it("caps the cart at 50 lines", () => {
    const raw = JSON.stringify(Array.from({ length: 80 }, (_, i) => ({ productId: uuid(i), quantity: 1 })));
    expect(parseStoredCart(raw)).toHaveLength(MAX_CART_LINES);
  });
});

describe("addToCart / cartReducer", () => {
  it("adds, increments and reports the limits", () => {
    let items: CartItem[] = [];
    let result = addToCart(items, A, 2);
    expect(result).toEqual({ items: [{ productId: A, quantity: 2 }], outcome: "added" });
    items = result.items;
    result = addToCart(items, A, 998);
    expect(result.outcome).toBe("added");
    expect(result.items[0]?.quantity).toBe(1000);
    result = addToCart(result.items, A, 1);
    expect(result.outcome).toBe("capped");
    expect(result.items[0]?.quantity).toBe(1000);
  });

  it("refuses a 51st distinct product and invalid ids/quantities", () => {
    const full = Array.from({ length: MAX_CART_LINES }, (_, i) => ({ productId: uuid(i), quantity: 1 }));
    expect(addToCart(full, A).outcome).toBe("cart_full");
    expect(addToCart(full, uuid(3)).outcome).toBe("added");
    expect(addToCart([], "nope").outcome).toBe("invalid");
    expect(addToCart([], A, 0).outcome).toBe("invalid");
    expect(addToCart([], A, Number.NaN).outcome).toBe("invalid");
  });

  it("sets quantity within 1..1000, removes, removes many and clears", () => {
    const start: CartItem[] = [
      { productId: A, quantity: 2 },
      { productId: B, quantity: 1 },
    ];
    expect(cartReducer(start, { type: "setQuantity", productId: A, quantity: 5000 })[0]?.quantity).toBe(1000);
    expect(cartReducer(start, { type: "setQuantity", productId: A, quantity: 0 })[0]?.quantity).toBe(1);
    expect(cartReducer(start, { type: "setQuantity", productId: uuid(9), quantity: 3 })).toBe(start);
    expect(cartReducer(start, { type: "remove", productId: A })).toEqual([{ productId: B, quantity: 1 }]);
    expect(cartReducer(start, { type: "removeMany", productIds: [A, B] })).toEqual([]);
    expect(cartReducer(start, { type: "clear" })).toEqual([]);
    expect(cartReducer([], { type: "clear" })).toEqual([]);
  });

  it("counts units", () => {
    expect(cartCount([{ productId: A, quantity: 2 }, { productId: B, quantity: 3 }])).toBe(5);
  });
});

describe("createCartStore", () => {
  it("persists per slug and returns a referentially stable snapshot", () => {
    const storage = memoryStorage();
    const store = createCartStore("acme", storage);
    expect(store.getSnapshot()).toEqual([]);
    expect(store.add(A, 2)).toBe("added");
    const snapshot = store.getSnapshot();
    expect(snapshot).toEqual([{ productId: A, quantity: 2 }]);
    expect(store.getSnapshot()).toBe(snapshot);
    expect(JSON.parse(storage.getItem(cartStorageKey("acme")) ?? "null")).toEqual(snapshot);
    expect(createCartStore("other", storage).getSnapshot()).toEqual([]);
    expect(createCartStore("acme", storage).getSnapshot()).toEqual(snapshot);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const store = createCartStore("acme", memoryStorage());
    let calls = 0;
    const unsubscribe = store.subscribe(() => (calls += 1));
    store.add(A);
    store.dispatch({ type: "setQuantity", productId: A, quantity: 4 });
    store.dispatch({ type: "setQuantity", productId: A, quantity: 4 });
    expect(calls).toBe(2);
    unsubscribe();
    store.dispatch({ type: "clear" });
    expect(calls).toBe(2);
    expect(store.getSnapshot()).toEqual([]);
  });

  it("recovers from corrupt storage and overwrites it on the next change", () => {
    const storage = memoryStorage();
    storage.setItem(cartStorageKey("acme"), "<<garbage>>");
    const store = createCartStore("acme", storage);
    expect(store.getSnapshot()).toEqual([]);
    store.add(B);
    expect(store.getSnapshot()).toEqual([{ productId: B, quantity: 1 }]);
  });

  it("keeps working in memory when storage is unavailable", () => {
    const store = createCartStore("acme", null);
    store.add(A, 3);
    expect(store.getSnapshot()).toEqual([{ productId: A, quantity: 3 }]);
  });

  it("falls back to memory when writes fail (quota / blocked storage)", () => {
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    const store = createCartStore("acme", broken);
    expect(store.getSnapshot()).toEqual([]);
    expect(store.add(A, 2)).toBe("added");
    expect(store.getSnapshot()).toEqual([{ productId: A, quantity: 2 }]);
    store.dispatch({ type: "clear" });
    expect(store.getSnapshot()).toEqual([]);
  });

  it("server snapshot is always empty", () => {
    const store = createCartStore("acme", memoryStorage());
    store.add(A);
    expect(store.getServerSnapshot()).toEqual([]);
  });
});
