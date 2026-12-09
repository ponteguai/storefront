export const dynamic = "force-dynamic";

/**
 * Liveness probe (Docker HEALTHCHECK, load balancers). It answers for any Host header and never calls the platform API:
 * the proxy matcher excludes this path, so no store lookup can happen here.
 */
export function GET(): Response {
  return Response.json({ status: "ok" }, { headers: { "cache-control": "no-store" } });
}
