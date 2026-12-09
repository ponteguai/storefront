import { isApiError } from "@/lib/api/client";
import { serverApi } from "@/lib/api/server-client";
import { buildSitemapXml } from "@/lib/seo";
import { absoluteStoreUrl, getRequestOrigin, loadProfile, readStoreContext } from "@/lib/server/store";

export const dynamic = "force-dynamic";

const PAGE = 100;
// Bounds the API reads one sitemap can cost (the platform's rate limit is per IP): 20 pages = 2000 products
const MAX_PAGES = 20;

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const ctx = await readStoreContext((await params).slug);
  if (!ctx) return new Response("Not found", { status: 404 });

  const profile = await loadProfile(ctx.slug);
  if (!profile.ok) {
    return profile.reason === "not_found"
      ? new Response("Not found", { status: 404 })
      : new Response("Temporarily unavailable", { status: 503, headers: { "retry-after": "30" } });
  }

  const origin = await getRequestOrigin();
  const url = (path: string) => absoluteStoreUrl(ctx, origin, profile.data, path);
  // A store in test mode is not indexed: its sitemap stays valid but lists nothing (and costs no catalog reads)
  if (profile.data.testMode) return sitemapResponse([]);
  const urls = [url("/")];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    try {
      const { items: products, total } = await serverApi.listProducts(
        ctx.slug,
        { limit: PAGE, offset: page * PAGE },
        { next: { revalidate: 300, tags: [`store:${ctx.slug}`, `products:${ctx.slug}`] } },
      );
      urls.push(...products.map((product) => url(`/produto/${encodeURIComponent(product.id)}`)));
      // With a known total there is no need for a final (empty) request
      if (products.length < PAGE || (total !== null && (page + 1) * PAGE >= total)) break;
    } catch (error) {
      // Nothing usable yet: ask crawlers to come back. Later pages failing just yields a shorter sitemap
      if (page === 0) {
        const retry = isApiError(error) && error.retryAfterSeconds ? error.retryAfterSeconds : 30;
        return new Response("Temporarily unavailable", { status: 503, headers: { "retry-after": String(Math.min(retry, 300)) } });
      }
      break;
    }
  }

  return sitemapResponse(urls);
}

function sitemapResponse(urls: string[]): Response {
  return new Response(buildSitemapXml(urls), {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
