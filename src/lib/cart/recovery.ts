import { ApiError, isApiError, type ApiClient } from "@/lib/api/client";
import type { Quote } from "@/lib/api/schemas";
import type { CartItem } from "./model";

export interface RecoveredQuote {
  /** Null when no item is left. */
  quote: Quote | null;
  /** Product ids that are no longer sold by the store and must leave the cart. */
  removedIds: string[];
}

const BATCH = 6;

/**
 * Prices a cart. When the API answers 400 (some product is gone) it checks the lines one by one with
 * `GET product`, reports the ones that disappeared, and prices what is left. Other failures (network, 429, 5xx)
 * propagate untouched: a transient error must never empty the buyer's cart.
 */
export async function quoteWithRecovery(
  api: Pick<ApiClient, "quote" | "getProduct">,
  slug: string,
  items: CartItem[],
  signal?: AbortSignal,
): Promise<RecoveredQuote> {
  if (items.length === 0) return { quote: null, removedIds: [] };

  try {
    return { quote: await api.quote(slug, items, { signal }), removedIds: [] };
  } catch (error) {
    if (!isApiError(error) || error.status !== 400) throw error;
  }

  const removedIds: string[] = [];
  for (let start = 0; start < items.length; start += BATCH) {
    const batch = items.slice(start, start + BATCH);
    const checks = await Promise.all(
      batch.map(async (item) => {
        try {
          await api.getProduct(slug, item.productId, { signal });
          return null;
        } catch (error) {
          // 404 = not published (or the id is not valid): drop it. Anything else aborts the whole recovery
          if (isApiError(error) && (error.status === 404 || error.status === 400)) return item.productId;
          throw error;
        }
      }),
    );
    for (const id of checks) if (id) removedIds.push(id);
  }

  const remaining = items.filter((item) => !removedIds.includes(item.productId));
  if (remaining.length === 0) return { quote: null, removedIds };
  if (removedIds.length === 0) {
    // 400 but every product still exists: the cart itself is invalid (limits). Surface the original problem
    throw new ApiError(400, "validation_error", "Carrinho inválido.");
  }
  return { quote: await api.quote(slug, remaining, { signal }), removedIds };
}
