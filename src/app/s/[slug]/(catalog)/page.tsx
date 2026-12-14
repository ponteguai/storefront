import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackageSearch } from "lucide-react";
import { LoadError } from "@/components/store/load-error";
import { Pagination } from "@/components/store/pagination";
import { ProductGrid } from "@/components/store/product-card";
import { Hero } from "@/components/theme/hero";
import { BannersCarousel } from "@/components/store/banners-carousel";
import { resolveBannerLinks } from "@/lib/banners";
import { HomeSections } from "@/components/theme/home-sections";
import { buttonClass } from "@/components/ui/button";
import { catalogPath, parseCatalogQuery } from "@/lib/catalog-query";
import { emptyStateAction, formatProductCount, paginationModel } from "@/lib/pagination";
import { catalogLinks, catalogTitle, describeStore } from "@/lib/seo";
import { absoluteStoreUrl, getRequestOrigin, getStoreContext, loadProducts, loadProfile, resolveTheme } from "@/lib/server/store";
import { storeHref } from "@/lib/tenancy/store-href";
import { heroContent, homeSections } from "@/lib/theme/sections";
import { layoutOf } from "@/lib/theme/tokens";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const ctx = await getStoreContext((await params).slug);
  const { q, page } = parseCatalogQuery(await searchParams);
  const [profile, products] = await Promise.all([loadProfile(ctx.slug), loadProducts(ctx.slug, q, page)]);
  const origin = await getRequestOrigin();
  const url = (query: string, target: number) => absoluteStoreUrl(ctx, origin, profile.ok ? profile.data : null, catalogPath(query, target));

  const model = products.ok
    ? paginationModel({ page, total: products.data.total, hasMore: products.data.hasMore })
    : { prev: null, next: null, outOfRange: false, lastPage: null };
  const links = catalogLinks({ q, page, model, url });

  return {
    // Always a title (a `title: undefined` here would replace the layout's default and leave the page without one)
    title: profile.ok ? catalogTitle(q, page, profile.data.name) : "Loja",
    ...(profile.ok ? { description: describeStore(profile.data.description, profile.data.name) } : {}),
    alternates: { canonical: links.canonical },
    pagination: { previous: links.previous ?? null, next: links.next ?? null },
    // Search results and pages beyond the last one are not worth indexing
    ...(links.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CatalogPage({ params, searchParams }: Props) {
  const ctx = await getStoreContext((await params).slug);
  const { q, page } = parseCatalogQuery(await searchParams);
  const [result, profile] = await Promise.all([loadProducts(ctx.slug, q, page), loadProfile(ctx.slug)]);

  if (!result.ok && result.reason === "not_found") notFound();
  if (!result.ok) return <LoadError retryAfterSeconds={result.retryAfterSeconds} />;

  const { products, hasMore, total } = result.data;
  const model = paginationModel({ page, total, hasMore });
  const theme = await resolveTheme(ctx.slug, profile.ok ? profile.data.theme : null);
  const layout = layoutOf(theme);

  // Hero and sections belong to the home page only (not to search results or later pages)
  const isHome = !q && page === 1;
  const hero = isHome && profile.ok ? heroContent(theme, profile.data.name) : null;
  const sections = isHome && profile.ok ? homeSections(theme, { products, profile: profile.data }) : [];
  const Heading = hero ? "h2" : "h1";
  const emptyAction = emptyStateAction({ q, page, model });

  return (
    <div>
      {isHome && profile.ok && profile.data.banners.length > 0 ? (
        <div className="mb-[var(--sf-section)]">
          <BannersCarousel banners={resolveBannerLinks(profile.data.banners, ctx)} />
        </div>
      ) : null}
      {hero && profile.ok ? <Hero hero={hero} profile={profile.data} /> : null}
      {theme && sections.length > 0 ? <HomeSections sections={sections} ctx={ctx} theme={theme} /> : null}

      <section id="produtos" aria-labelledby="catalogo" className={hero || sections.length > 0 ? "mt-[var(--sf-section)] scroll-mt-24" : "scroll-mt-24"}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <Heading id="catalogo" className="font-heading text-2xl font-bold text-gray-950">
            {q ? `Resultados para “${q}”` : hero || sections.length > 0 ? "Todos os produtos" : "Produtos"}
          </Heading>
          {total !== null ? (
            <p className="text-sm text-gray-600" data-result-count>
              {formatProductCount(total)}
              {model.totalPages !== null && model.totalPages > 1 && !model.outOfRange ? ` · página ${page} de ${model.totalPages}` : ""}
            </p>
          ) : null}
        </div>

        {products.length === 0 ? (
          <div className="mx-auto max-w-md py-16 text-center">
            <PackageSearch aria-hidden className="mx-auto size-12 text-gray-400" />
            <p className="mt-4 text-lg font-semibold text-gray-900">
              {model.outOfRange
                ? `Esta página não existe: a última é a ${model.lastPage}.`
                : page > 1
                  ? "Não há mais produtos nesta página."
                  : q
                    ? "Nenhum produto encontrado."
                    : "Esta loja ainda não tem produtos."}
            </p>
            {emptyAction ? (
              <Link href={storeHref(ctx, catalogPath(emptyAction.q, emptyAction.page))} className={buttonClass({ variant: "secondary", className: "mt-4" })}>
                {emptyAction.label}
              </Link>
            ) : null}
          </div>
        ) : (
          <ProductGrid products={products} ctx={ctx} card={layout.card} grid={layout.grid} priorityCount={page === 1 && !hero ? 4 : 0} />
        )}

        <Pagination model={model} q={q} ctx={ctx} />
      </section>
    </div>
  );
}
