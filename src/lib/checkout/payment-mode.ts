import type { CheckoutResult } from "@/lib/api/schemas";
import { formatBRL } from "@/lib/format/money";
import type { OrderNotice } from "@/lib/order-status";

/**
 * Submit button and the line under it. With a payment gateway the buyer pays right after ("Pagar R$ …", the quoted total;
 * just "Pagar" until the quote is known); without one the store takes the order and arranges the payment ("Fazer pedido").
 */
export function checkoutCopy(onlinePayments: boolean, totalCents: number | null = null): { submit: string; footnote: string } {
  return onlinePayments
    ? { submit: totalCents === null ? "Pagar" : `Pagar ${formatBRL(totalCents)}`, footnote: "Você será direcionado ao ambiente seguro de pagamento." }
    : { submit: "Fazer pedido", footnote: "A loja recebe seu pedido e entra em contato com você para combinar o pagamento." };
}

export type AfterCheckout = { kind: "pay"; url: string } | { kind: "order"; notice: OrderNotice | null };

/**
 * Where the buyer goes once the order exists. `saved`: the order token was stored on this device.
 * Without a payment gateway there is never a payment step, whatever else the answer carries.
 */
export function afterCheckout(result: Pick<CheckoutResult, "checkoutUrl" | "paymentIssue" | "onlinePayments">, saved: boolean): AfterCheckout {
  if (!result.onlinePayments) return { kind: "order", notice: "em-verificacao" };
  if (result.checkoutUrl && saved) return { kind: "pay", url: result.checkoutUrl };
  const notice = !saved
    ? "guardar-link"
    : result.paymentIssue === "not_available"
      ? "sem-pagamento"
      : result.paymentIssue === "gateway_error"
        ? "erro-pagamento"
        : null;
  return { kind: "order", notice };
}
