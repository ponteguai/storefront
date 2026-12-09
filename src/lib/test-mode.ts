export const TEST_MODE_BANNER_TEXT = "Loja em modo de teste: nenhuma compra aqui é real e nenhum pagamento será cobrado";
export const CHECKOUT_TEST_NOTE = "Este é um pedido de teste. Use os dados de pagamento de teste informados pela loja.";
export const TEST_ORDER_TITLE = "Pedido de teste";
export const TEST_ORDER_TEXT = "Este pedido foi feito com a loja em modo de teste: nenhum pagamento real foi cobrado.";

/**
 * Literal colors (inline style), like the preview banner: `.store-themed` re-points Tailwind's palette to the theme, so
 * utility colors could end up unreadable. Near-black on amber is about 10:1 and also stands apart from the dark preview banner.
 */
export const TEST_MODE_COLORS = { background: "#fbbf24", color: "#111827" } as const;

/** Robots directive of a store in test mode: its pages are never indexed (canonical URLs stay as they are). */
export const TEST_MODE_ROBOTS = { index: false, follow: false } as const;
