import type { Refund, ShipmentEvent } from "@/lib/api/schemas";
import { formatBRL, formatDateTime } from "@/lib/format/money";
import { shipmentStatusLabel } from "@/lib/order-status";

/** Events shown before the rest is folded into a native disclosure. */
export const EVENTS_VISIBLE = 5;

export interface ShipmentEventView {
  /** ISO timestamp for `<time dateTime>`; null when the date is unusable. */
  iso: string | null;
  /** pt-BR date and time (America/Sao_Paulo); null when the date is unusable. */
  whenLabel: string | null;
  /** Text label of the shipment status (never conveyed by color alone); null for plain notes. */
  statusLabel: string | null;
  description: string;
  location: string | null;
}

const timeOf = (iso: string): number | null => {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
};

/**
 * The public shipment timeline, newest first. The API already sends it in that order; sorting here is defensive
 * (stable: events with equal or unusable dates keep the order they arrived in, unusable ones go last).
 */
export function shipmentEventViews(events: readonly ShipmentEvent[]): ShipmentEventView[] {
  return events
    .map((event, index) => ({ event, index, time: timeOf(event.occurredAt) }))
    .sort((a, b) => {
      if (a.time === null && b.time === null) return a.index - b.index;
      if (a.time === null) return 1;
      if (b.time === null) return -1;
      return b.time - a.time || a.index - b.index;
    })
    .map(({ event, time }) => ({
      iso: time === null ? null : new Date(time).toISOString(),
      whenLabel: time === null ? null : formatDateTime(event.occurredAt),
      statusLabel: event.status ? shipmentStatusLabel(event.status) : null,
      description: event.description.trim(),
      location: event.location?.trim() || null,
    }))
    .filter((view) => view.description !== "" || view.statusLabel !== null);
}

export type RefundLine = { label: string; cents: number; emphasis?: boolean };

export interface RefundBannerModel {
  kind: Refund["status"];
  title: string;
  text: string;
  lines: RefundLine[];
  /** What the buyer effectively paid after the refund; null while nothing has been returned yet. */
  netPaidCents: number | null;
}

/** Polite pt-BR copy and amounts for the refund banner of the order page. Null when there is no refund. */
export function refundBanner(refund: Refund | null, totalCents: number): RefundBannerModel | null {
  if (!refund) return null;
  const { refundedCents: refunded, pendingCents: pending } = refund;
  const netPaidCents = refunded > 0 ? Math.max(0, totalCents - refunded) : null;

  const lines: RefundLine[] = [{ label: "Total do pedido", cents: totalCents }];
  if (refunded > 0) lines.push({ label: "Já devolvido", cents: refunded });
  if (pending > 0) lines.push({ label: "Devolução em andamento", cents: pending });
  if (netPaidCents !== null) lines.push({ label: "Valor pago, descontado o reembolso", cents: netPaidCents, emphasis: true });

  const delay = "Dependendo do meio de pagamento, o valor pode levar alguns dias para aparecer na sua fatura ou conta.";

  if (refund.status === "full") {
    return {
      kind: "full",
      title: "Reembolso concluído",
      text: refunded > 0 ? `Devolvemos ${formatBRL(refunded)} a você. ${delay}` : `O valor deste pedido foi devolvido a você. ${delay}`,
      lines,
      netPaidCents,
    };
  }
  if (refund.status === "partial") {
    return {
      kind: "partial",
      title: "Reembolso parcial",
      text: `Devolvemos ${formatBRL(refunded)} do valor do pedido.${pending > 0 ? ` Outros ${formatBRL(pending)} ainda aguardam confirmação do meio de pagamento.` : ` ${delay}`}`,
      lines,
      netPaidCents,
    };
  }
  return {
    kind: "pending",
    title: "Reembolso em andamento",
    text: `Pedimos a devolução de ${formatBRL(pending)} e estamos aguardando a confirmação do meio de pagamento. Você não precisa fazer nada: o andamento aparece aqui quando você atualizar a página.`,
    lines,
    netPaidCents,
  };
}
