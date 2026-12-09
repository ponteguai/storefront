import { describe, expect, it } from "vitest";
import { PAGE_SIZE, emptyStateAction, formatProductCount, pageWindow, paginationModel, totalPagesOf } from "./pagination";

describe("totalPagesOf", () => {
  it("rounds up and never goes below one page", () => {
    expect(totalPagesOf(0)).toBe(1);
    expect(totalPagesOf(1)).toBe(1);
    expect(totalPagesOf(PAGE_SIZE)).toBe(1);
    expect(totalPagesOf(PAGE_SIZE + 1)).toBe(2);
    expect(totalPagesOf(137)).toBe(6);
  });
});

describe("pageWindow", () => {
  it("shows every page when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it("collapses long ranges with gaps, keeping first, last and neighbors", () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, "gap", 20]);
    expect(pageWindow(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "gap", 19, 20]);
  });

  it("never replaces a single skipped page with a gap", () => {
    expect(pageWindow(4, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20]);
    expect(pageWindow(17, 20)).toEqual([1, "gap", 16, 17, 18, 19, 20]);
  });

  it("is strictly increasing, starts at 1, ends at the last page, with no gaps next to each other", () => {
    for (let total = 1; total <= 30; total += 1) {
      for (let current = 1; current <= total; current += 1) {
        const items = pageWindow(current, total);
        const pages = items.filter((item): item is number => item !== "gap");
        expect(pages[0]).toBe(1);
        expect(pages[pages.length - 1]).toBe(total);
        expect(pages).toContain(current);
        expect([...pages].sort((a, b) => a - b)).toEqual(pages);
        for (let i = 1; i < items.length; i += 1) expect(items[i] === "gap" && items[i - 1] === "gap").toBe(false);
      }
    }
  });
});

describe("paginationModel with a known total", () => {
  it("first, middle and last pages", () => {
    expect(paginationModel({ page: 1, total: 100, hasMore: true })).toMatchObject({ prev: null, next: 2, totalPages: 5, outOfRange: false, lastPage: 5 });
    expect(paginationModel({ page: 3, total: 100, hasMore: true })).toMatchObject({ prev: 2, next: 4 });
    expect(paginationModel({ page: 5, total: 100, hasMore: false })).toMatchObject({ prev: 4, next: null });
  });

  it("trusts the total over the has-more flag", () => {
    expect(paginationModel({ page: 1, total: 24, hasMore: true }).next).toBeNull();
    expect(paginationModel({ page: 1, total: 25, hasMore: false }).next).toBe(2);
  });

  it("a single page (or none) needs no navigation", () => {
    const one = paginationModel({ page: 1, total: 10, hasMore: false });
    expect(one).toMatchObject({ prev: null, next: null, totalPages: 1, pages: [1] });
    expect(paginationModel({ page: 1, total: 0, hasMore: false })).toMatchObject({ prev: null, next: null, pages: [1] });
  });

  it("flags a page beyond the last one and offers the last page, never a dead prev/next", () => {
    const out = paginationModel({ page: 9, total: 50, hasMore: false });
    expect(out).toMatchObject({ outOfRange: true, lastPage: 3, prev: null, next: null, pages: [] });
    expect(paginationModel({ page: 2, total: 0, hasMore: false })).toMatchObject({ outOfRange: true, lastPage: 1 });
  });
});

describe("paginationModel without a total (header missing)", () => {
  it("falls back to previous/next from the has-more flag", () => {
    expect(paginationModel({ page: 1, total: null, hasMore: true })).toEqual({ current: 1, totalPages: null, prev: null, next: 2, pages: [], outOfRange: false, lastPage: null });
    expect(paginationModel({ page: 3, total: null, hasMore: false })).toMatchObject({ prev: 2, next: null, totalPages: null });
    expect(paginationModel({ page: 1, total: null, hasMore: false })).toMatchObject({ prev: null, next: null });
  });
});

describe("emptyStateAction (regression: 'Ver todos os produtos' must clear the search)", () => {
  const inRange = { outOfRange: false, lastPage: 3 };

  it("an empty search offers all products, without the search term", () => {
    expect(emptyStateAction({ q: "nada", page: 1, model: inRange })).toEqual({ q: "", page: 1, label: "Ver todos os produtos" });
  });

  it("past the last page it goes to the last page and keeps the search", () => {
    const out = { outOfRange: true, lastPage: 3 };
    expect(emptyStateAction({ q: "", page: 9, model: out })).toEqual({ q: "", page: 3, label: "Ir para a última página" });
    expect(emptyStateAction({ q: "tenis", page: 9, model: out })).toEqual({ q: "tenis", page: 3, label: "Ir para a última página" });
  });

  it("a deep empty page (no total) goes back to the start; an empty store offers nothing", () => {
    expect(emptyStateAction({ q: "", page: 4, model: { outOfRange: false, lastPage: null } })).toEqual({ q: "", page: 1, label: "Voltar ao início" });
    expect(emptyStateAction({ q: "", page: 1, model: { outOfRange: false, lastPage: null } })).toBeNull();
  });
});

describe("formatProductCount", () => {
  it("pluralizes in pt-BR", () => {
    expect(formatProductCount(0)).toBe("Nenhum produto");
    expect(formatProductCount(1)).toBe("1 produto");
    expect(formatProductCount(24)).toBe("24 produtos");
    expect(formatProductCount(1234)).toBe("1.234 produtos");
  });
});
