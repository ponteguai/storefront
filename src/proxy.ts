import { NextResponse, type NextRequest } from "next/server";
import { serverApiHeaders, serverApiUrl } from "@/lib/api/server-client";
import { readTenancyConfig } from "@/lib/tenancy/hosts";
import { createApiResolver } from "@/lib/tenancy/api-resolver";
import { createCachedResolver } from "@/lib/tenancy/resolve-cache";
import { decideRoute } from "@/lib/tenancy/routing";
import { EXTERNAL_FRONTEND_HEADER, STORE_MODE_HEADER } from "@/lib/tenancy/headers";
import { apiOriginFrom, sentryOriginFromDsn } from "@/lib/security/csp";
import { previewResponseHeaders } from "@/lib/security/headers";
import { PREVIEW_HEADER, PREVIEW_PARAM, parsePreviewToken } from "@/lib/theme/preview";

const tenancy = readTenancyConfig();
const apiOrigin = apiOriginFrom(process.env.NEXT_PUBLIC_API_URL);
const sentryOrigin = sentryOriginFromDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);
// Best-effort per-instance cache (30 s found / 10 s not found); the shared layer is the API's own CDN cache. Nothing
// here is needed for correctness, so a cold or recycled serverless instance just asks the API again
const resolver = createCachedResolver(createApiResolver(serverApiUrl(), undefined, undefined, serverApiHeaders()));

const NOT_FOUND_PATH = "/_store-not-found";
const EXTERNAL_PATH = "/externo";

function requestProtocol(request: NextRequest): "http" | "https" {
  // Behind TLS termination the app sees http: with a platform domain (production) every public URL is https
  if (tenancy.platformDomain) return "https";
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded === "http" || forwarded === "https") return forwarded;
  return request.nextUrl.protocol === "http:" ? "http" : "https";
}

const UNAVAILABLE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Loja temporariamente indisponível</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.5rem;text-align:center;color:#1f2937"><h1 style="font-size:1.5rem">Estamos com muito acesso</h1><p>Não foi possível abrir a loja agora. Aguarde alguns instantes e atualize a página.</p></body></html>`;

async function route(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;

  const host = request.headers.get("host") ?? request.nextUrl.host;
  const protocol = requestProtocol(request);
  const decision = await decideRoute({ host, pathname, search }, tenancy, resolver);

  switch (decision.type) {
    case "redirect": {
      const location = decision.location.startsWith("/") ? `${protocol}://${host}${decision.location}` : decision.location;
      return NextResponse.redirect(location, 308);
    }
    case "platform-robots":
      return NextResponse.next();
    case "docs":
      // Served by the app routes under (docs): same host, no store lookup, no store headers
      return NextResponse.next();
    case "unavailable":
      return new NextResponse(UNAVAILABLE_HTML, {
        status: 503,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "retry-after": String(Math.min(Math.max(decision.retryAfterSeconds, 1), 60)),
          "cache-control": "no-store",
        },
      });
    case "external-frontend": {
      const headers = new Headers(request.headers);
      headers.set(EXTERNAL_FRONTEND_HEADER, decision.url);
      const response = NextResponse.rewrite(new URL(EXTERNAL_PATH, request.url), { request: { headers } });
      response.headers.set("x-robots-tag", "noindex, nofollow");
      response.headers.set("cache-control", "no-store");
      return response;
    }
    case "not-found": {
      const response = NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url));
      response.headers.set("x-robots-tag", "noindex");
      return response;
    }
    case "rewrite": {
      // Replacing the header here also discards anything a client may have sent under the same name
      const headers = new Headers(request.headers);
      headers.set(STORE_MODE_HEADER, decision.mode);
      headers.delete(PREVIEW_HEADER);
      const previewParam = request.nextUrl.searchParams.get(PREVIEW_PARAM);
      // A malformed token is passed on as "invalid": the page shows the "expired" notice without calling the API
      if (previewParam) headers.set(PREVIEW_HEADER, parsePreviewToken(previewParam) ?? "invalid");
      const url = request.nextUrl.clone();
      url.pathname = decision.internalPath;
      const response = NextResponse.rewrite(url, { request: { headers } });
      if (decision.externalPath === "/pedido" || decision.externalPath.startsWith("/pedido/")) {
        // The URL is a secret: no referrer, no indexing, no caching
        response.headers.set("referrer-policy", "no-referrer");
        response.headers.set("x-robots-tag", "noindex, nofollow, noarchive");
        response.headers.set("cache-control", "no-store");
      }
      return response;
    }
  }
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const response = await route(request);
  if (request.nextUrl.searchParams.has(PREVIEW_PARAM)) {
    // A design preview is shown inside the dashboard's iframe: only these responses may be framed, only by those
    // origins (the generic rule in next.config.ts skips requests with ?preview and denies framing everywhere else)
    const headers = previewResponseHeaders({ apiOrigin, dev: process.env.NODE_ENV !== "production", dashboardOrigins: process.env.DASHBOARD_ORIGINS, sentryOrigin });
    for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    response.headers.delete("x-frame-options");
  }
  return response;
}

export const config = {
  // Static assets and the health probe bypass the proxy entirely (/api/health is called with arbitrary Host headers and
  // must never trigger a store lookup); everything else (pages, robots.txt, sitemap.xml) is routed by host
  matcher: ["/((?!api/health|_next/static|_next/image|favicon.ico).*)"],
};
