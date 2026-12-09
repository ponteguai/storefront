"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Minus, Plus, ShoppingCart } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { useCart } from "@/components/cart/use-cart";
import { useStore } from "@/components/store/store-provider";
import { MAX_CART_LINES, MAX_QUANTITY, clampQuantity, type AddOutcome } from "@/lib/cart/model";

function outcomeMessage(outcome: AddOutcome, name: string): { text: string; ok: boolean } {
  switch (outcome) {
    case "added":
      return { text: `${name} foi adicionado ao carrinho.`, ok: true };
    case "capped":
      return { text: `Quantidade máxima por produto: ${MAX_QUANTITY}. Ajustamos o carrinho.`, ok: true };
    case "cart_full":
      return { text: `O carrinho comporta até ${MAX_CART_LINES} produtos diferentes.`, ok: false };
    case "invalid":
      return { text: "Não foi possível adicionar este produto.", ok: false };
  }
}

function useFeedback() {
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = (next: { text: string; ok: boolean }) => {
    setMessage(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 4000);
  };
  return { message, show };
}

/** Compact button for catalog cards. */
export function AddToCartButton({ productId, name }: { productId: string; name: string }) {
  const { add } = useCart();
  const { message, show } = useFeedback();
  const [done, setDone] = useState(false);

  return (
    <div>
      <Button
        size="md"
        className="w-full"
        aria-label={`Adicionar ${name} ao carrinho`}
        onClick={() => {
          const result = outcomeMessage(add(productId, 1), name);
          setDone(result.ok);
          show(result);
        }}
      >
        {done ? <Check aria-hidden className="size-4" /> : <ShoppingCart aria-hidden className="size-4" />}
        Adicionar
      </Button>
      <p role="status" aria-live="polite" className={`mt-1 min-h-4 text-xs ${message?.ok === false ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </div>
  );
}

/** Quantity picker + add button for the product page. */
export function AddToCartForm({ productId, name }: { productId: string; name: string }) {
  const { href } = useStore();
  const { add } = useCart();
  const { message, show } = useFeedback();
  const [quantity, setQuantity] = useState("1");
  const parsed = clampQuantity(Number(quantity) || 1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="quantity" className="mb-1 block text-sm font-medium text-gray-800">
            Quantidade
          </label>
          <div className="flex items-center rounded-lg border border-gray-300 bg-white">
            <button
              type="button"
              aria-label="Diminuir quantidade"
              className="grid size-11 place-items-center rounded-l-lg hover:bg-gray-100"
              onClick={() => setQuantity(String(Math.max(1, parsed - 1)))}
            >
              <Minus aria-hidden className="size-4" />
            </button>
            <input
              id="quantity"
              inputMode="numeric"
              pattern="[0-9]*"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value.replace(/\D/g, "").slice(0, 4))}
              onBlur={() => setQuantity(String(parsed))}
              className="h-11 w-16 border-x border-gray-300 text-center text-base outline-offset-0"
            />
            <button
              type="button"
              aria-label="Aumentar quantidade"
              className="grid size-11 place-items-center rounded-r-lg hover:bg-gray-100"
              onClick={() => setQuantity(String(Math.min(MAX_QUANTITY, parsed + 1)))}
            >
              <Plus aria-hidden className="size-4" />
            </button>
          </div>
        </div>
        <Button
          size="lg"
          className="flex-1 sm:flex-none"
          onClick={() => {
            setQuantity(String(parsed));
            show(outcomeMessage(add(productId, parsed), name));
          }}
        >
          <ShoppingCart aria-hidden className="size-5" />
          Adicionar ao carrinho
        </Button>
      </div>
      <div role="status" aria-live="polite" className="min-h-6 text-sm">
        {message ? (
          <p className={message.ok ? "text-green-800" : "text-red-700"}>
            {message.text}{" "}
            {message.ok ? (
              <Link href={href("/carrinho")} className={buttonClass({ variant: "ghost", size: "sm", className: "underline" })}>
                Ver carrinho
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}
