"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCw, ShoppingBag, Trash2, X } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useStore } from "@/components/store/store-provider";
import { formatBRL } from "@/lib/format/money";
import type { Quote } from "@/lib/api/schemas";
import { QuantityStepper } from "./quantity-stepper";
import { useCart } from "./use-cart";
import { useQuote } from "./use-quote";

export function EmptyCart() {
  const { href } = useStore();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <ShoppingBag aria-hidden className="mx-auto size-12 text-gray-400" />
      <h2 className="mt-4 text-xl font-semibold text-gray-950">Seu carrinho está vazio</h2>
      <p className="mt-2 text-gray-600">Escolha alguns produtos e eles aparecem aqui.</p>
      <Link href={href("/")} className={buttonClass({ className: "mt-6" })}>
        Ver produtos
      </Link>
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-3">
      <span className="sr-only">Carregando carrinho…</span>
      {[0, 1].map((row) => (
        <div key={row} className="h-24 animate-pulse rounded-xl bg-gray-200" />
      ))}
    </div>
  );
}

export function CartView() {
  const { href } = useStore();
  const cart = useCart();
  const { state, notice, dismissNotice, reload } = useQuote(cart.items, cart.removeMany);
  const [confirmingClear, setConfirmingClear] = useState(false);

  if (!cart.hydrated) return <CartSkeleton />;

  const quote: Quote | null = state.status === "ready" ? state.quote : state.status === "loading" ? state.previous : null;
  const lineOf = (productId: string) => quote?.lines.find((line) => line.productId === productId);
  const ready = state.status === "ready";

  const noticeBlock = notice ? (
    <div role="status" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p>{notice}</p>
      <button type="button" onClick={dismissNotice} aria-label="Fechar aviso" className="grid size-8 shrink-0 place-items-center rounded hover:bg-amber-100">
        <X aria-hidden className="size-4" />
      </button>
    </div>
  ) : null;

  if (cart.items.length === 0) {
    return (
      <div>
        {noticeBlock}
        <EmptyCart />
      </div>
    );
  }

  const estimate = cart.items.reduce<number | null>((sum, item) => {
    const line = lineOf(item.productId);
    return sum === null || !line ? null : sum + line.unitPriceCents * item.quantity;
  }, 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div>
        {noticeBlock}
        <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
          {cart.items.map((item) => {
            const line = lineOf(item.productId);
            const name = line?.name ?? "Produto";
            return (
              <li key={item.productId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  {line ? (
                    <Link href={href(`/produto/${encodeURIComponent(item.productId)}`)} className="line-clamp-2 font-medium text-gray-900 hover:underline">
                      {name}
                    </Link>
                  ) : (
                    <span className="block h-5 w-40 animate-pulse rounded bg-gray-200" aria-label="Carregando produto" />
                  )}
                  {line ? <p className="mt-0.5 text-sm text-gray-600">{formatBRL(line.unitPriceCents)} cada</p> : null}
                </div>
                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <QuantityStepper value={item.quantity} label={name} onChange={(next) => cart.setQuantity(item.productId, next)} />
                  <p className="w-28 text-right text-base font-bold text-gray-950">
                    {line ? formatBRL(line.quantity === item.quantity ? line.lineTotalCents : line.unitPriceCents * item.quantity) : "—"}
                  </p>
                  <button
                    type="button"
                    onClick={() => cart.remove(item.productId)}
                    aria-label={`Remover ${name} do carrinho`}
                    className="grid size-11 place-items-center rounded-lg text-red-700 hover:bg-red-50"
                  >
                    <Trash2 aria-hidden className="size-5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <aside aria-labelledby="resumo" className="h-fit rounded-xl border border-gray-200 bg-white p-4 lg:sticky lg:top-20">
        <h2 id="resumo" className="text-lg font-semibold text-gray-950">
          Resumo
        </h2>
        <dl className="mt-3 flex items-baseline justify-between">
          <dt className="text-gray-700">Total</dt>
          <dd className="text-2xl font-bold text-gray-950" aria-busy={state.status === "loading"}>
            {ready ? formatBRL(state.quote.totalCents) : estimate !== null ? formatBRL(estimate) : "—"}
          </dd>
        </dl>
        <p role="status" className="mt-1 min-h-5 text-xs text-gray-600">
          {state.status === "loading" ? "Atualizando preços…" : ready ? "Preços confirmados pela loja." : ""}
        </p>

        {state.status === "error" ? (
          <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <p>{state.message}</p>
            <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
              <RefreshCw aria-hidden className="size-4" />
              Tentar novamente
            </Button>
          </div>
        ) : null}

        {ready ? (
          <Link href={href("/checkout")} className={buttonClass({ size: "lg", className: "mt-4 w-full" })}>
            Finalizar compra
          </Link>
        ) : (
          <Button size="lg" className="mt-4 w-full" disabled aria-disabled>
            Finalizar compra
          </Button>
        )}
        <Link href={href("/")} className={buttonClass({ variant: "ghost", className: "mt-2 w-full" })}>
          Continuar comprando
        </Link>
        <Button variant="danger" size="sm" className="mt-2 w-full" onClick={() => setConfirmingClear(true)}>
          Esvaziar carrinho
        </Button>
        <ConfirmDialog
          open={confirmingClear}
          title="Esvaziar o carrinho?"
          description="Todos os produtos serão removidos do carrinho."
          confirmLabel="Esvaziar"
          onCancel={() => setConfirmingClear(false)}
          onConfirm={() => {
            setConfirmingClear(false);
            cart.clear();
          }}
        />
      </aside>
    </div>
  );
}
