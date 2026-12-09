import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { AddToCartForm } from "@/components/store/add-to-cart";
import { JsonLd } from "@/components/store/json-ld";
import { LoadError } from "@/components/store/load-error";
import { ProductImage } from "@/components/store/product-image";
import { centsToDecimal, formatBRL } from "@/lib/format/money";
import { absoluteStoreUrl, getRequestOrigin, getStoreContext, loadProduct, loadProfile } from "@/lib/server/store";
import { storeHref } from "@/lib/tenancy/store-href";

type Props = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, id } = await params;
  const ctx = await getStoreContext(slug);
  const result = await loadProduct(ctx.slug, id);
  if (!result.ok) return { title: "Produto não encontrado", robots: { index: false } };

  const product = result.data;
  const profile = await loadProfile(ctx.slug);
  const url = absoluteStoreUrl(ctx, await getRequestOrigin(), profile.ok ? profile.data : null, `/produto/${encodeURIComponent(product.id)}`);
  const description = product.description?.replace(/\s+/g, " ").trim().slice(0, 200) || `${product.name} por ${formatBRL(product.priceCents)}.`;
  const image = product.imageUrls[0];

  return {
    title: product.name,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      url,
      title: product.name,
      description,
      locale: "pt_BR",
      ...(image ? { images: [{ url: image, alt: product.name }] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: product.name, description },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug, id } = await params;
  const ctx = await getStoreContext(slug);
  const result = await loadProduct(ctx.slug, id);

  if (!result.ok && result.reason === "not_found") notFound();
  if (!result.ok) return <LoadError retryAfterSeconds={result.retryAfterSeconds} />;

  const product = result.data;
  const profile = await loadProfile(ctx.slug);
  const url = absoluteStoreUrl(ctx, await getRequestOrigin(), profile.ok ? profile.data : null, `/produto/${encodeURIComponent(product.id)}`);
  const [mainImage, ...otherImages] = product.imageUrls;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku || undefined,
    description: product.description ?? undefined,
    image: product.imageUrls.length > 0 ? product.imageUrls : undefined,
    offers: {
      "@type": "Offer",
      url,
      price: centsToDecimal(product.priceCents),
      priceCurrency: "BRL",
      availability: "https://schema.org/InStock",
      ...(profile.ok ? { seller: { "@type": "Organization", name: profile.data.name } } : {}),
    },
  };

  return (
    <article>
      <JsonLd data={jsonLd} />
      <Link href={storeHref(ctx, "/")} className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-text hover:underline">
        <ChevronLeft aria-hidden className="size-4" />
        Todos os produtos
      </Link>

      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
            <ProductImage src={mainImage} alt={product.name} sizes="(min-width: 768px) 50vw, 100vw" priority />
          </div>
          {otherImages.length > 0 ? (
            <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
              {otherImages.slice(0, 9).map((src, index) => (
                <li key={src} className="relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
                  <ProductImage src={src} alt={`${product.name}, foto ${index + 2}`} sizes="(min-width: 768px) 10vw, 25vw" />
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-gray-950 sm:text-3xl">{product.name}</h1>
            {product.sku ? <p className="mt-1 text-sm text-gray-600">Código: {product.sku}</p> : null}
          </div>
          <p className="text-3xl font-bold text-gray-950">{formatBRL(product.priceCents)}</p>
          <AddToCartForm productId={product.id} name={product.name} />
          {product.description ? (
            <section aria-labelledby="descricao">
              <h2 id="descricao" className="text-base font-semibold text-gray-900">
                Descrição
              </h2>
              {/* Plain text from the tenant: React escapes it, whitespace-pre-line keeps its line breaks */}
              <p className="mt-2 whitespace-pre-line break-words text-gray-700">{product.description}</p>
            </section>
          ) : null}
        </div>
      </div>
    </article>
  );
}
