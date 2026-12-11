export type StepState = "done" | "current" | "todo";

export interface TimelineStep {
  key: "received" | "payment" | "fulfillment" | "completed";
  label: string;
  state: StepState;
}

export interface OrderTimeline {
  cancelled: boolean;
  steps: TimelineStep[];
}

/** Label of an unpaid order: without a payment gateway the store reviews it and arranges the payment with the buyer. */
export const UNPAID_LABEL = { online: "Aguardando pagamento", offline: "Em verificação" } as const;

/**
 * Maps the platform's order status to the buyer-facing timeline. Unknown statuses are shown as "received".
 * `onlinePayments: false` (store without a payment gateway) shows the unpaid step as "Em verificação".
 */
export function orderTimeline(status: string, { onlinePayments = true }: { onlinePayments?: boolean } = {}): OrderTimeline {
  const cancelled = status === "cancelled";
  const progress: Record<string, number> = { pending_payment: 1, paid: 2, in_fulfillment: 2, completed: 4 };
  const current = cancelled ? 1 : (progress[status] ?? 1);
  const paid = !cancelled && current >= 2;

  const labels: [TimelineStep["key"], string][] = [
    ["received", "Pedido recebido"],
    ["payment", paid ? "Pagamento confirmado" : onlinePayments ? UNPAID_LABEL.online : UNPAID_LABEL.offline],
    ["fulfillment", "Em preparação e envio"],
    ["completed", "Pedido concluído"],
  ];

  return {
    cancelled,
    steps: labels.map(([key, label], index) => ({
      key,
      label,
      state: index < current ? "done" : index === current && !cancelled && current < 4 ? "current" : "todo",
    })),
  };
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Aguardando pagamento",
  paid: "Pago",
  in_fulfillment: "Em preparação",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export const orderStatusLabel = (status: string): string => ORDER_STATUS_LABELS[status] ?? "Em andamento";

const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando envio",
  posted: "Postado",
  in_transit: "Em trânsito",
  delivered: "Entregue",
  failed: "Problema na entrega",
  cancelled: "Envio cancelado",
};

export const shipmentStatusLabel = (status: string): string => SHIPMENT_STATUS_LABELS[status] ?? "Em andamento";

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando pagamento",
  paid: "Pagamento confirmado",
  failed: "Pagamento não aprovado",
  canceled: "Pagamento cancelado",
  refunded: "Pagamento reembolsado",
  partially_refunded: "Pagamento parcialmente reembolsado",
};

export const paymentStatusLabel = (status: string): string => PAYMENT_STATUS_LABELS[status] ?? "Em andamento";

export interface PaymentSummary {
  label: string;
  /** Extra explanation under the label. */
  text: string | null;
  /** Show "Pagar agora" (and the new-link button). */
  canPay: boolean;
}

/** What the order page says about the payment, and whether the buyer may pay online. */
export function paymentSummary(order: { status: string; onlinePayments: boolean; payment: { status: string } | null }): PaymentSummary {
  const awaitingPayment = order.status === "pending_payment";
  if (awaitingPayment && !order.onlinePayments) {
    return { label: UNPAID_LABEL.offline, text: "A loja vai entrar em contato com você para combinar o pagamento.", canPay: false };
  }
  const label = order.payment ? paymentStatusLabel(order.payment.status) : awaitingPayment ? UNPAID_LABEL.online : orderStatusLabel(order.status);
  return { label, text: null, canPay: awaitingPayment };
}

export type OrderNotice = "sem-pagamento" | "erro-pagamento" | "guardar-link" | "em-verificacao";

export const ORDER_NOTICES: Record<OrderNotice, { title: string; text: string }> = {
  "em-verificacao": {
    title: "Pedido recebido — em verificação",
    text: "A loja vai entrar em contato com você para combinar o pagamento. Guarde o link desta página: é por ele que você acompanha o pedido.",
  },
  "sem-pagamento": {
    title: "Pedido recebido!",
    text: "A loja ainda não habilitou o pagamento online. Ela vai entrar em contato com você para combinar o pagamento.",
  },
  "erro-pagamento": {
    title: "Pedido recebido, mas o pagamento não abriu",
    text: "Não conseguimos gerar o link de pagamento agora. Seu pedido está salvo: tente novamente em alguns minutos usando o botão “Pagar agora” abaixo.",
  },
  "guardar-link": {
    title: "Guarde o link desta página",
    text: "Não conseguimos salvar o pedido neste aparelho. Adicione esta página aos favoritos ou copie o endereço: ele é a única forma de acompanhar o pedido.",
  },
};

export function parseOrderNotice(value: string | string[] | undefined): OrderNotice | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "sem-pagamento" || raw === "erro-pagamento" || raw === "guardar-link" || raw === "em-verificacao" ? raw : null;
}
