"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, CircleAlert, Loader2, PackageOpen, RefreshCw } from "lucide-react";
import { RefundBanner } from "./refund-banner";
import { ReviewForm } from "./review-form";
import { Shipments } from "./shipments";
import { Button, buttonClass } from "@/components/ui/button";
import { useStore, getBrowserApi } from "@/components/store/store-provider";
import { TestOrderBanner } from "@/components/store/test-mode";
import { isApiError } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/messages";
import type { PublicOrder, ReviewFormData } from "@/lib/api/schemas";
import { formatBRL, formatDateTime } from "@/lib/format/money";
import { formatCep } from "@/lib/checkout/address";
import {
  ORDER_NOTICES,
  orderTimeline,
  paymentSummary,
  type OrderNotice,
} from "@/lib/order-status";
import { cn } from "@/lib/utils";

type State =
  | { status: "loading" }
  | { status: "ready"; order: PublicOrder; refreshError: string | null }
  | { status: "not_found" }
  | { status: "error"; message: string };

export function OrderNotFound() {
  const { href } = useStore();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <PackageOpen aria-hidden className="mx-auto size-12 text-gray-400" />
      <h2 className="mt-4 text-xl font-semibold text-gray-950">Pedido não encontrado</h2>
      <p className="mt-2 text-gray-600">
        O link pode estar incompleto ou incorreto. Use o endereço exato que você recebeu ao finalizar a compra, ou fale com a loja.
      </p>
      <Link href={href("/")} className={buttonClass({ className: "mt-6" })}>
        Ir para a loja
      </Link>
    </div>
  );
}

function Timeline({ status, onlinePayments }: { status: string; onlinePayments: boolean }) {
  const { cancelled, steps } = orderTimeline(status, { onlinePayments });
  if (cancelled) {
    return (
      <p role="status" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-900">
        Este pedido foi cancelado. Em caso de dúvida, fale com a loja.
      </p>
    );
  }
  return (
    <ol aria-label="Andamento do pedido" className="grid gap-3 sm:grid-cols-4">
      {steps.map((step, index) => (
        <li key={step.key} aria-current={step.state === "current" ? "step" : undefined} className="flex items-center gap-3 sm:flex-col sm:items-start">
          <span
            aria-hidden
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold",
              step.state === "done" && "border-brand bg-brand text-brand-foreground",
              step.state === "current" && "border-brand text-brand-text",
              step.state === "todo" && "border-gray-300 text-gray-500",
            )}
          >
            {step.state === "done" ? <Check className="size-4" /> : index + 1}
          </span>
          <span className={cn("text-sm", step.state === "todo" ? "text-gray-600" : "font-semibold text-gray-950")}>
            {step.label}
            <span className="sr-only">{step.state === "done" ? " (concluído)" : step.state === "current" ? " (etapa atual)" : " (pendente)"}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function PaymentSection({ order, token }: { order: PublicOrder; token: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const summary = paymentSummary(order);
  const link = order.payment?.checkoutUrl ?? null;

  async function requestLink() {
    setPending(true);
    setError(null);
    try {
      const { checkoutUrl } = await getBrowserApi().createPaymentLink(token);
      if (checkoutUrl) {
        window.location.assign(checkoutUrl);
        return;
      }
      setError("O pagamento online não está disponível para este pedido. Fale com a loja.");
    } catch (failure) {
      setError(describeApiError(failure, "payment"));
    }
    setPending(false);
  }

  return (
    <section aria-labelledby="pagamento" className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 id="pagamento" className="text-lg font-semibold text-gray-950">
        Pagamento
      </h2>
      <p className="mt-1 text-sm text-gray-700">{summary.label}</p>
      {summary.text ? <p className="mt-1 text-sm text-gray-700">{summary.text}</p> : null}

      {summary.canPay ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {link ? (
            <a href={link} rel="noopener noreferrer" className={buttonClass({ size: "lg" })}>
              Pagar agora
            </a>
          ) : (
            <Button size="lg" onClick={requestLink} disabled={pending}>
              {pending ? <Loader2 aria-hidden className="size-5 animate-spin" /> : null}
              Pagar agora
            </Button>
          )}
          {link ? (
            <Button variant="ghost" size="sm" onClick={requestLink} disabled={pending}>
              {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
              O link expirou? Gerar um novo
            </Button>
          ) : null}
        </div>
      ) : null}

      <div role="alert" aria-live="assertive" className={error ? "mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" : "sr-only"}>
        {error}
      </div>
    </section>
  );
}

function DeliveryInfo({ address }: { address: PublicOrder["shippingAddress"] }) {
  return (
    <section aria-labelledby="entrega" className="rounded-xl border border-gray-200 bg-white p-4">
      <h2 id="entrega" className="text-lg font-semibold text-gray-950">
        Entrega
      </h2>
      {address ? (
        <address className="mt-2 text-sm not-italic text-gray-800">
          <p className="font-medium text-gray-950">Quem recebe: {address.recipientName}</p>
          <p className="break-words">
            {address.street}, {address.number}
            {address.complement ? ` — ${address.complement}` : ""}
          </p>
          <p className="break-words">{address.neighborhood}</p>
          <p className="break-words">
            {address.city}/{address.state} · CEP {formatCep(address.postalCode)}
          </p>
        </address>
      ) : (
        <p className="mt-2 text-sm text-gray-800">Retirada com a loja.</p>
      )}
    </section>
  );
}

/** Order tracking. Always fetched in the browser, straight from the API: the page is private and never cached. */
export function OrderView({ token, notice }: { token: string; notice: OrderNotice | null }) {
  const { href } = useStore();
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [reviewForm, setReviewForm] = useState<ReviewFormData | null>(null);
  // The review is an extra: the page works when it cannot be read, and it is read again when a shipment changes
  const shipmentsKey = state.status === "ready" ? state.order.shipments.map((shipment) => shipment.status).join(",") : null;

  useEffect(() => {
    if (shipmentsKey === null) return;
    const controller = new AbortController();
    getBrowserApi()
      .getOrderReview(token, { signal: controller.signal })
      .then(setReviewForm)
      .catch(() => undefined);
    return () => controller.abort();
  }, [token, shipmentsKey]);

  const load = useCallback(async (signal?: AbortSignal): Promise<State | null> => {
    try {
      const order = await getBrowserApi().getOrder(token, { signal });
      return { status: "ready", order, refreshError: null };
    } catch (error) {
      if (signal?.aborted) return null;
      if (isApiError(error) && error.status === 404) return { status: "not_found" };
      return { status: "error", message: describeApiError(error, "order") };
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then((next) => {
      if (next) setState(next);
    });
    return () => controller.abort();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    const next = await load();
    setState((current) => {
      if (!next) return current;
      // Keep what the buyer already sees when a refresh fails
      if (next.status === "error" && current.status === "ready") return { ...current, refreshError: next.message };
      return next;
    });
    setRefreshing(false);
  }

  if (state.status === "loading") {
    return (
      <div aria-busy="true" role="status" className="space-y-3">
        <span className="sr-only">Carregando pedido…</span>
        <div className="h-24 animate-pulse rounded-xl bg-gray-200" />
        <div className="h-40 animate-pulse rounded-xl bg-gray-200" />
      </div>
    );
  }
  if (state.status === "not_found") return <OrderNotFound />;
  if (state.status === "error") {
    return (
      <div role="alert" className="mx-auto max-w-md py-12 text-center">
        <CircleAlert aria-hidden className="mx-auto size-10 text-red-700" />
        <p className="mt-3 text-gray-800">{state.message}</p>
        <Button className="mt-4" variant="secondary" onClick={refresh} disabled={refreshing}>
          <RefreshCw aria-hidden className={cn("size-4", refreshing && "animate-spin")} />
          Tentar novamente
        </Button>
      </div>
    );
  }

  const { order, refreshError } = state;
  const created = formatDateTime(order.createdAt);
  const noticeContent = notice ? ORDER_NOTICES[notice] : null;

  return (
    <div className="space-y-5">
      {order.isTest ? <TestOrderBanner /> : null}
      {noticeContent ? (
        <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-950">
          <p className="font-semibold">{noticeContent.title}</p>
          <p className="mt-1 text-sm">{noticeContent.text}</p>
          {notice === "em-verificacao" ? (
            <p className="mt-2 text-sm">
              Link para acompanhar:{" "}
              <a href={href(`/pedido/${token}`)} className="break-all font-medium underline">
                {`${window.location.origin}${href(`/pedido/${token}`)}`}
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-950">Pedido #{order.reference}</h1>
          <p className="text-sm text-gray-600">
            {order.store.name}
            {created ? ` · feito em ${created}` : ""}
          </p>
        </div>
        <Button variant="secondary" onClick={refresh} disabled={refreshing}>
          <RefreshCw aria-hidden className={cn("size-4", refreshing && "animate-spin")} />
          {refreshing ? "Atualizando…" : "Atualizar"}
        </Button>
      </div>

      <div role="alert" aria-live="assertive" className={refreshError ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" : "sr-only"}>
        {refreshError}
      </div>

      <section aria-labelledby="andamento" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 id="andamento" className="mb-3 text-lg font-semibold text-gray-950">
          Andamento
        </h2>
        <Timeline status={order.status} onlinePayments={order.onlinePayments} />
      </section>

      <PaymentSection key={order.payment?.checkoutUrl ?? order.status} order={order} token={token} />

      <RefundBanner refund={order.refund} totalCents={order.totalCents} />

      <DeliveryInfo address={order.shippingAddress} />

      <Shipments shipments={order.shipments} />

      {reviewForm && (reviewForm.canReview || reviewForm.review) ? (
        <section aria-labelledby="avaliacao" className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 id="avaliacao" className="mb-3 text-lg font-semibold text-gray-950">
            Avaliação
          </h2>
          <ReviewForm key={reviewForm.review?.updatedAt ?? "new"} form={reviewForm} save={(input) => getBrowserApi().rateOrder(token, input)} />
        </section>
      ) : null}

      <section aria-labelledby="itens" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 id="itens" className="text-lg font-semibold text-gray-950">
          Itens do pedido
        </h2>
        <ul className="mt-2 divide-y divide-gray-100 text-sm">
          {order.items.map((item, index) => (
            <li key={index} className="flex justify-between gap-3 py-2">
              <span className="min-w-0 break-words text-gray-800">
                {item.quantity} × {item.description}
              </span>
              <span className="shrink-0 font-medium text-gray-950">{formatBRL(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t border-gray-200 pt-3 text-base font-bold text-gray-950">
          <span>Total</span>
          <span>{formatBRL(order.totalCents)}</span>
        </p>
      </section>

      <Link href={href("/")} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline">
        Voltar para a loja
      </Link>
    </div>
  );
}
