import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { catalogPath } from "@/lib/catalog-query";
import type { PaginationModel } from "@/lib/pagination";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";
import { cn } from "@/lib/utils";

const cell = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--sf-radius-button)] px-3 text-sm font-medium";

/**
 * Catalog pager. Every link points to a page that exists (previous/next only when there is one; numbers only up to the
 * last page when the API sent the total) and keeps the search term. Without a total only previous/next are offered.
 */
export function Pagination({ model, q, ctx }: { model: PaginationModel; q: string; ctx: StoreContext }) {
  const hasPrev = model.prev !== null;
  const hasNext = model.next !== null;
  if (!hasPrev && !hasNext && model.pages.length <= 1) return null;

  const href = (page: number) => storeHref(ctx, catalogPath(q, page));

  return (
    <nav aria-label="Paginação" className="mt-8">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {hasPrev ? (
          <li>
            <Link href={href(model.prev as number)} rel="prev" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              <ChevronLeft aria-hidden className="size-4" />
              Anterior
            </Link>
          </li>
        ) : null}

        {model.pages.length > 0 ? (
          model.pages.map((item, index) =>
            item === "gap" ? (
              <li key={`gap-${index}`} aria-hidden className="px-1 text-gray-500">
                …
              </li>
            ) : item === model.current ? (
              <li key={item}>
                <span aria-current="page" className={cn(cell, "bg-brand text-brand-foreground")}>
                  <span className="sr-only">Página </span>
                  {item}
                  <span className="sr-only"> (página atual)</span>
                </span>
              </li>
            ) : (
              <li key={item}>
                <Link href={href(item)} prefetch={false} aria-label={`Ir para a página ${item}`} className={cn(cell, "border border-gray-300 bg-white text-gray-900 hover:bg-gray-50")}>
                  {item}
                </Link>
              </li>
            ),
          )
        ) : (
          <li>
            <span aria-current="page" className="px-3 text-sm text-gray-600">
              Página {model.current}
            </span>
          </li>
        )}

        {hasNext ? (
          <li>
            <Link href={href(model.next as number)} rel="next" prefetch={false} className={buttonClass({ variant: "secondary" })}>
              Próxima
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
