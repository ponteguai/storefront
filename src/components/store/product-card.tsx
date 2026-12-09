import Link from "next/link";
import type { Product } from "@/lib/api/schemas";
import { formatBRL } from "@/lib/format/money";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";
import type { StoreTheme } from "@/lib/theme/schema";
import { GRID_CLASSES } from "@/lib/theme/tokens";
import { cn } from "@/lib/utils";
import { AddToCartButton } from "./add-to-cart";
import { ProductImage } from "./product-image";

type CardStyle = StoreTheme["layout"]["card"];
type GridStyle = StoreTheme["layout"]["grid"];

const SIZES: Record<GridStyle, string> = {
  "grid-2": "(min-width: 420px) 50vw, 100vw",
  "grid-3": "(min-width: 768px) 33vw, 50vw",
  "grid-4": "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw",
  list: "160px",
};

const CONTAINER: Record<CardStyle, string> = {
  bordered: "overflow-hidden rounded-xl border border-gray-200 bg-white",
  flat: "",
  shadow: "overflow-hidden rounded-xl bg-white shadow-md",
  overlay: "overflow-hidden rounded-xl bg-white shadow-sm",
};

export function ProductCard({
  product,
  ctx,
  priority = false,
  card = "bordered",
  grid = "grid-4",
}: {
  product: Product;
  ctx: StoreContext;
  priority?: boolean;
  card?: CardStyle;
  grid?: GridStyle;
}) {
  const link = storeHref(ctx, `/produto/${encodeURIComponent(product.id)}`);
  const list = grid === "list";
  const overlay = card === "overlay" && !list;
  const image = (
    <ProductImage src={product.imageUrls[0]} alt={product.name} sizes={SIZES[grid]} priority={priority} />
  );

  return (
    <li className={cn("flex", list ? "flex-row" : "flex-col", CONTAINER[card])} data-card={card}>
      {/* No prefetch: every prefetched card would cost the platform API a read from the server's shared IP */}
      <Link href={link} prefetch={false} className={cn("group", list ? "flex flex-1 flex-row" : "flex-1")}>
        <div
          className={cn(
            "relative overflow-hidden bg-gray-100",
            list ? "aspect-square w-28 shrink-0 sm:w-40" : "aspect-square",
            card === "flat" && "rounded-xl",
          )}
        >
          {image}
          {overlay ? (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-[var(--sf-pad)] pb-[var(--sf-pad)] pt-12 text-[#ffffff]">
              <h3 className="line-clamp-2 text-sm font-medium">{product.name}</h3>
              <p className="text-lg font-bold">{formatBRL(product.priceCents)}</p>
            </div>
          ) : null}
        </div>
        {overlay ? null : (
          <div className={cn("space-y-1", list ? "p-3" : card === "flat" ? "py-[var(--sf-pad)]" : "p-[var(--sf-pad)]")}>
            <h3 className="line-clamp-2 text-sm font-medium text-gray-900 group-hover:underline">{product.name}</h3>
            <p className="text-lg font-bold text-gray-950">{formatBRL(product.priceCents)}</p>
          </div>
        )}
      </Link>
      <div className={cn(list ? "flex w-36 shrink-0 items-end p-[var(--sf-pad)] sm:w-44" : card === "flat" ? "pt-0" : "p-[var(--sf-pad)] pt-0")}>
        <div className="w-full">
          <AddToCartButton productId={product.id} name={product.name} />
        </div>
      </div>
    </li>
  );
}

export function ProductGrid({
  products,
  ctx,
  card = "bordered",
  grid = "grid-4",
  priorityCount = 0,
}: {
  products: Product[];
  ctx: StoreContext;
  card?: CardStyle;
  grid?: GridStyle;
  priorityCount?: number;
}) {
  return (
    <ul className={cn("mt-5 grid gap-[var(--sf-gap-sm)] sm:gap-[var(--sf-gap)]", GRID_CLASSES[grid])} data-grid={grid}>
      {products.map((product, index) => (
        <ProductCard key={product.id} product={product} ctx={ctx} card={card} grid={grid} priority={index < priorityCount} />
      ))}
    </ul>
  );
}
