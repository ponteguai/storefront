import { pluralize } from "@/lib/format/money";

export const PAGE_SIZE = 24;

export type PageItem = number | "gap";

export interface PaginationModel {
  current: number;
  /** Null when the API did not tell the total: only previous/next can be offered. */
  totalPages: number | null;
  prev: number | null;
  next: number | null;
  /** Page numbers to render (with gaps) when the total is known; empty otherwise. */
  pages: PageItem[];
  /** The requested page is beyond the last one (total known): the list is empty and `lastPage` is the way back. */
  outOfRange: boolean;
  lastPage: number | null;
}

export const totalPagesOf = (total: number, pageSize = PAGE_SIZE): number => Math.max(1, Math.ceil(total / pageSize));

/**
 * The way out of an empty catalog page: past the last page it goes to the last page (keeping the search);
 * an empty search result clears the search ("Ver todos os produtos"); a deeper page goes back to the first.
 * Null when there is nowhere to go (an empty store).
 */
export function emptyStateAction(input: { q: string; page: number; model: Pick<PaginationModel, "outOfRange" | "lastPage"> }): { q: string; page: number; label: string } | null {
  const { q, page, model } = input;
  if (model.outOfRange && model.lastPage) return { q, page: model.lastPage, label: "Ir para a última página" };
  if (q) return { q: "", page: 1, label: "Ver todos os produtos" };
  if (page > 1) return { q: "", page: 1, label: "Voltar ao início" };
  return null;
}

/**
 * Numbers to show in a pager: first, last, the current page and its neighbors, with "gap" where pages are skipped
 * (a gap is never used for a single skipped page: that page is shown instead).
 */
export function pageWindow(current: number, totalPages: number, siblings = 1): PageItem[] {
  if (totalPages <= 1) return [1];
  const wanted = new Set<number>([1, totalPages]);
  for (let page = current - siblings; page <= current + siblings; page += 1) {
    if (page >= 1 && page <= totalPages) wanted.add(page);
  }
  const sorted = [...wanted].sort((a, b) => a - b);
  const result: PageItem[] = [];
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && page - previous > 1) result.push(page - previous === 2 ? previous + 1 : "gap");
    result.push(page);
  });
  return result;
}

export function paginationModel(input: { page: number; total: number | null; hasMore: boolean; pageSize?: number }): PaginationModel {
  const { page, total, hasMore, pageSize = PAGE_SIZE } = input;

  if (total === null) {
    return { current: page, totalPages: null, prev: page > 1 ? page - 1 : null, next: hasMore ? page + 1 : null, pages: [], outOfRange: false, lastPage: null };
  }

  const totalPages = totalPagesOf(total, pageSize);
  if (page > totalPages) {
    return { current: page, totalPages, prev: null, next: null, pages: [], outOfRange: true, lastPage: totalPages };
  }
  return {
    current: page,
    totalPages,
    prev: page > 1 ? page - 1 : null,
    next: page < totalPages ? page + 1 : null,
    pages: pageWindow(page, totalPages),
    outOfRange: false,
    lastPage: totalPages,
  };
}

/** "Nenhum produto", "1 produto", "1.234 produtos". */
export function formatProductCount(total: number): string {
  if (total === 0) return "Nenhum produto";
  return `${new Intl.NumberFormat("pt-BR").format(total)} ${pluralize(total, "produto", "produtos")}`;
}
