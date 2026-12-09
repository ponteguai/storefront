"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { cartCount, type AddOutcome } from "@/lib/cart/model";
import { getCartStore } from "@/lib/cart/cart-store";
import { useStore } from "@/components/store/store-provider";

const subscribeNever = () => () => {};

/** True once the app has hydrated in the browser (localStorage is only readable from then on). */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

export function useCart() {
  const { slug } = useStore();
  const store = getCartStore(slug);
  const items = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const hydrated = useHydrated();

  const add = useCallback((productId: string, quantity?: number): AddOutcome => store.add(productId, quantity), [store]);
  const setQuantity = useCallback((productId: string, quantity: number) => store.dispatch({ type: "setQuantity", productId, quantity }), [store]);
  const remove = useCallback((productId: string) => store.dispatch({ type: "remove", productId }), [store]);
  const removeMany = useCallback((productIds: string[]) => store.dispatch({ type: "removeMany", productIds }), [store]);
  const clear = useCallback(() => store.dispatch({ type: "clear" }), [store]);
  const count = useMemo(() => cartCount(items), [items]);

  return { items, count, hydrated, add, setQuantity, remove, removeMany, clear };
}
