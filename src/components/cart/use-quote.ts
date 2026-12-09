"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isApiError } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/messages";
import type { Quote } from "@/lib/api/schemas";
import { quoteWithRecovery } from "@/lib/cart/recovery";
import type { CartItem } from "@/lib/cart/model";
import { getBrowserApi, useStore } from "@/components/store/store-provider";

type Settled = { key: string; quote: Quote | null; error: string | null };

export type QuoteState =
  | { status: "empty" }
  | { status: "loading"; previous: Quote | null }
  | { status: "ready"; quote: Quote }
  | { status: "error"; message: string };

const DEBOUNCE_MS = 400;

/**
 * Server-priced view of the cart. Quotes are debounced and stale answers are discarded. Products that
 * disappeared are removed from the cart (via `onRemoved`) and reported in `notice`.
 */
export function useQuote(items: CartItem[], onRemoved: (ids: string[]) => void) {
  const { slug } = useStore();
  const key = useMemo(() => JSON.stringify(items), [items]);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const names = useRef(new Map<string, string>());
  const onRemovedRef = useRef(onRemoved);

  useEffect(() => {
    onRemovedRef.current = onRemoved;
  });

  useEffect(() => {
    if (items.length === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await quoteWithRecovery(getBrowserApi(), slug, items, controller.signal);
        if (controller.signal.aborted) return;
        for (const line of result.quote?.lines ?? []) names.current.set(line.productId, line.name);
        if (result.removedIds.length > 0) {
          const labels = result.removedIds.map((id) => names.current.get(id) ?? "um produto");
          setNotice(
            `${result.removedIds.length === 1 ? "Um item foi removido" : `${result.removedIds.length} itens foram removidos`} do carrinho porque não ${
              result.removedIds.length === 1 ? "está mais disponível" : "estão mais disponíveis"
            }: ${labels.join(", ")}.`,
          );
          // Removing changes the cart, which triggers a fresh quote for what is left
          onRemovedRef.current(result.removedIds);
          return;
        }
        setSettled({ key, quote: result.quote, error: null });
      } catch (error) {
        if (controller.signal.aborted || (isApiError(error) && error.code === "aborted")) return;
        setSettled({ key, quote: null, error: describeApiError(error, "quote") });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [items, key, slug, reloadNonce]);

  const state: QuoteState = useMemo(() => {
    if (items.length === 0) return { status: "empty" };
    if (settled?.key === key) {
      return settled.quote ? { status: "ready", quote: settled.quote } : { status: "error", message: settled.error ?? "Erro desconhecido." };
    }
    return { status: "loading", previous: settled?.quote ?? null };
  }, [items.length, settled, key]);

  const reload = useCallback(() => {
    setSettled(null);
    setReloadNonce((value) => value + 1);
  }, []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  return { state, notice, dismissNotice, reload };
}
