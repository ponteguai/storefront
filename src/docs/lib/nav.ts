import type { Doc } from "./content";

export interface NavSection {
  title: string;
  /** Slugs under /docs/ in display order. */
  pages: string[];
}

/** Explicit order of the sidebar. A test fails when a page is missing here or a slug does not exist. */
export const NAV: NavSection[] = [
  { title: "Start here", pages: ["getting-started", "concepts"] },
  {
    title: "Public API",
    pages: ["public-api/overview", "public-api/errors", "public-api/checkout-flow", "public-api/order-tracking", "public-api/order-reviews"],
  },
  { title: "Building a storefront", pages: ["storefront/building", "storefront/themes", "storefront/custom-domains"] },
  { title: "MCP server", pages: ["mcp/overview", "mcp/authenticated", "mcp/clients", "mcp/prompts", "custom-frontend"] },
  { title: "Operations", pages: ["emails", "security", "faq"] },
];

export const flatNav = (): string[] => NAV.flatMap((section) => section.pages);

/** The store owner's manual (pt-BR). Explicit order; a test fails when a page is missing or a slug does not exist. */
export const MANUAL_NAV: NavSection[] = [
  { title: "Comece por aqui", pages: ["primeiros-passos", "glossario"] },
  { title: "Vender", pages: ["catalogo", "loja", "aparencia", "pagamentos"] },
  { title: "Pedidos e clientes", pages: ["pedidos", "envios", "reembolsos", "clientes", "avaliacoes", "pedidos-sob-consulta"] },
  { title: "WhatsApp e IA", pages: ["whatsapp-canais", "agentes", "conversas", "analises", "acesso-por-ia"] },
  { title: "Domínio e equipe", pages: ["dominios", "equipe", "atividade", "assinatura", "conta-suspensa"] },
  { title: "Cuidados e ajuda", pages: ["seguranca", "checklist-de-lancamento", "problemas-e-faq"] },
];

export const manualFlatNav = (): string[] => MANUAL_NAV.flatMap((section) => section.pages);

export function neighbours(slug: string[], order: string[] = flatNav()): { prev?: string; next?: string } {
  const index = order.indexOf(slug.join("/"));
  if (index === -1) return {};
  return { prev: order[index - 1], next: order[index + 1] };
}

export const titleOf = (slug: string, docs: Doc[]): string => docs.find((doc) => doc.slug.join("/") === slug)?.title ?? slug;
