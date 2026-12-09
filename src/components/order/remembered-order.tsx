"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { PackageOpen } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { useStore } from "@/components/store/store-provider";
import { browserStorage } from "@/lib/cart/storage";
import { recallOrderToken } from "@/lib/checkout/order-token";
import { OrderView } from "./order-view";

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

/** `/pedido` without a token: show the last order this browser placed in this store. */
export function RememberedOrder() {
  const { slug, href } = useStore();
  const token = useSyncExternalStore(
    subscribe,
    () => recallOrderToken(browserStorage("local"), slug),
    () => undefined,
  );

  if (token === undefined) {
    return <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-gray-200" />;
  }
  if (token === null) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <PackageOpen aria-hidden className="mx-auto size-12 text-gray-400" />
        <h1 className="mt-4 text-xl font-semibold text-gray-950">Nenhum pedido neste aparelho</h1>
        <p className="mt-2 text-gray-600">
          Para acompanhar um pedido, abra o link que você recebeu ao finalizar a compra. Se perdeu o link, fale com a loja.
        </p>
        <Link href={href("/")} className={buttonClass({ className: "mt-6" })}>
          Ir para a loja
        </Link>
      </div>
    );
  }
  return <OrderView token={token} notice={null} />;
}
