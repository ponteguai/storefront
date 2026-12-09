import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import type { StoreProfile } from "@/lib/api/schemas";
import { PREVIEW_PARAM } from "@/lib/theme/preview";
import type { StoreTheme } from "@/lib/theme/schema";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";
import { cn } from "@/lib/utils";
import { CartBadge } from "./cart-badge";

type HeaderStyle = StoreTheme["layout"]["header"];

function Brand({ profile, ctx, center = false }: { profile: StoreProfile; ctx: StoreContext; center?: boolean }) {
  return (
    <Link
      href={storeHref(ctx, "/")}
      className={cn("flex min-h-11 shrink-0 items-center gap-2 rounded-lg", center && "justify-center")}
      aria-label={`${profile.name}: página inicial`}
    >
      {profile.logoUrl ? (
        <Image src={profile.logoUrl} alt="" width={160} height={40} unoptimized priority className="h-10 w-auto max-w-40 object-contain" />
      ) : null}
      <span className={profile.logoUrl ? "sr-only" : "font-heading text-lg font-bold text-gray-950"}>{profile.name}</span>
    </Link>
  );
}

export function SearchForm({ ctx, id, className }: { ctx: StoreContext; id: string; className?: string }) {
  return (
    <form action={storeHref({ ...ctx, preview: null }, "/")} method="get" role="search" className={className}>
      {/* A plain GET form drops the query string of its action: carry the preview token as a field */}
      {ctx.preview ? <input type="hidden" name={PREVIEW_PARAM} value={ctx.preview} /> : null}
      <label htmlFor={id} className="sr-only">
        Buscar produtos
      </label>
      <div className="relative w-full">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" />
        <input
          id={id}
          name="q"
          type="search"
          maxLength={100}
          placeholder="Buscar produtos"
          className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-base"
        />
      </div>
    </form>
  );
}

export function StoreHeader({ profile, ctx, variant = "left" }: { profile: StoreProfile; ctx: StoreContext; variant?: HeaderStyle }) {
  const shell = "border-b border-gray-200 bg-white/95 backdrop-blur";

  if (variant === "centered") {
    return (
      <header className={shell} data-header="centered">
        <div className="mx-auto max-w-6xl px-4 py-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <SearchForm ctx={ctx} id="q" className="hidden max-w-xs sm:block" />
            <span className="sm:hidden" aria-hidden />
            <Brand profile={profile} ctx={ctx} center />
            <div className="flex justify-end">
              <CartBadge />
            </div>
          </div>
          <SearchForm ctx={ctx} id="q-mobile" className="mt-2 sm:hidden" />
        </div>
      </header>
    );
  }

  if (variant === "minimal") {
    return (
      <header className={shell} data-header="minimal">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
          <Brand profile={profile} ctx={ctx} />
          <div className="ml-auto flex items-center gap-1">
            {/* No JavaScript: <details> is natively keyboard accessible */}
            <details className="relative">
              <summary
                aria-label="Buscar produtos"
                className="grid size-11 cursor-pointer list-none place-items-center rounded-lg text-gray-900 hover:bg-gray-100 [&::-webkit-details-marker]:hidden"
              >
                <Search aria-hidden className="size-6" />
              </summary>
              <SearchForm ctx={ctx} id="q" className="absolute right-0 top-12 z-10 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-gray-200 bg-white p-2 shadow-lg" />
            </details>
            <CartBadge />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className={shell} data-header="left">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <Brand profile={profile} ctx={ctx} />
        <SearchForm ctx={ctx} id="q" className="ml-auto flex min-w-0 flex-1 justify-end sm:max-w-md" />
        <CartBadge />
      </div>
    </header>
  );
}
