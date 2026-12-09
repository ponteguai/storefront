import { buildRobotsTxt } from "@/lib/seo";
import { absoluteStoreUrl, getRequestOrigin, loadProfile, readStoreContext } from "@/lib/server/store";
import { storeHref } from "@/lib/tenancy/store-href";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const ctx = await readStoreContext((await params).slug);
  if (!ctx) return new Response("Not found", { status: 404 });

  const profile = await loadProfile(ctx.slug);
  if (!profile.ok && profile.reason === "not_found") return new Response("Not found", { status: 404 });

  const origin = await getRequestOrigin();
  const body = buildRobotsTxt({
    // Still "Allow: /": crawlers must be able to fetch pages to see their noindex. A store in test mode lists no sitemap
    sitemapUrl: profile.ok && profile.data.testMode ? null : absoluteStoreUrl(ctx, origin, profile.ok ? profile.data : null, "/sitemap.xml"),
    disallow: ["/carrinho", "/checkout", "/pedido"].map((path) => storeHref(ctx, path)),
  });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
}
