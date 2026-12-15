import { isApiError } from "./client";

export type ErrorContext = "quote" | "checkout" | "order" | "payment" | "catalog" | "review";

function waitText(seconds: number | null): string {
  if (!seconds || seconds < 1) return "alguns instantes";
  if (seconds < 60) return `${seconds} ${seconds === 1 ? "segundo" : "segundos"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
}

/** Buyer-facing pt-BR text for an API failure. The API's own (English) messages are never shown. */
export function describeApiError(error: unknown, context: ErrorContext): string {
  if (!isApiError(error)) return "Algo deu errado. Tente novamente.";

  if (error.status === 0) {
    return error.code === "timeout"
      ? "A loja demorou demais para responder. Tente novamente."
      : "Não foi possível conectar. Verifique sua internet e tente novamente.";
  }
  if (error.status === 429) {
    return `Muitas tentativas em pouco tempo. Aguarde ${waitText(error.retryAfterSeconds)} e tente de novo.`;
  }
  if (error.status === 404) {
    return context === "order" || context === "payment" || context === "review" ? "Pedido não encontrado." : "Não encontramos o que você procura.";
  }
  if (error.status === 400) {
    if (context === "review") return "Escolha de 1 a 5 estrelas. O comentário pode ter até 1000 caracteres.";
    if (context === "checkout") return "Não foi possível finalizar o pedido. Confira seus dados e os itens do carrinho.";
    if (context === "quote") return "Alguns itens do carrinho não estão mais disponíveis.";
    return "Requisição inválida.";
  }
  if (error.status === 422 && context === "review") return "Você poderá avaliar o pedido depois que ele for entregue.";
  if (error.status === 422 && context === "payment") {
    return "Este pedido não está aguardando pagamento ou a loja ainda não aceita pagamento online. Fale com a loja.";
  }
  if (error.status === 502) {
    return context === "payment"
      ? "O provedor de pagamento está indisponível no momento. Tente novamente em alguns minutos."
      : "Serviço temporariamente indisponível. Tente novamente em instantes.";
  }
  return "Serviço temporariamente indisponível. Tente novamente em instantes.";
}
