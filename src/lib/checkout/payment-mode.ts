import type { CheckoutResult } from "@/lib/api/schemas";
import type { OrderNotice } from "@/lib/order-status";

/** Submit button and the line under it: a store without a payment gateway takes the order without any payment step. */
export function checkoutCopy(onlinePayments: boolean): { submit: string; footnote: string } {
  return onlinePayments
    ? { submit: "Confirmar pedido", footnote: "Ao confirmar, a loja recebe seu pedido e você segue para o pagamento, quando disponível." }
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
