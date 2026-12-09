"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart/use-cart";
import { useStore } from "@/components/store/store-provider";

export function CartBadge() {
  const { href } = useStore();
  const { count, hydrated } = useCart();
  const label = hydrated && count > 0 ? `Carrinho, ${count} ${count === 1 ? "item" : "itens"}` : "Carrinho";

  return (
    <Link
      href={href("/carrinho")}
      aria-label={label}
      className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-gray-900 hover:bg-gray-100"
    >
      <ShoppingCart aria-hidden className="size-6" />
      {hydrated && count > 0 ? (
        <span
          aria-hidden
          className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-brand px-1.5 text-center text-xs font-bold leading-5 text-brand-foreground"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
