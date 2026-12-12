import { buildCsp, previewFrameAncestors } from "./csp";

export interface HeaderRule {
  source: string;
  missing?: { type: "query"; key: string }[];
  headers: { key: string; value: string }[];
}

export const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), usb=(), payment=(self)";

/** Header rules for next.config.ts, in application order (later rules win for the same header). */
export function buildHeaderRules({ apiOrigin, dev, sentryOrigin }: { apiOrigin: string; dev: boolean; sentryOrigin?: string | null }): HeaderRule[] {
  return [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
        { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      ],
    },
    // Clickjacking protection and CSP everywhere EXCEPT design-preview requests (?preview=...): the proxy gives those a
    // CSP whose frame-ancestors lists DASHBOARD_ORIGINS (read at runtime) and no X-Frame-Options
    {
      source: "/:path*",
      missing: [{ type: "query", key: "preview" }],
      headers: [
        { key: "Content-Security-Policy", value: buildCsp({ apiOrigin, dev, sentryOrigin }) },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    },
    // The order URL is a secret (path mode adds a slug segment)
    ...["/pedido/:path*", "/:slug/pedido/:path*"].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "Cache-Control", value: "no-store" },
      ],
    })),
  ];
}

/**
 * Headers of a design-preview response (set by the proxy at runtime): framable by this site and the dashboard origins
 * only, never cached, never indexed. There is deliberately no X-Frame-Options here.
 */
export function previewResponseHeaders({
  apiOrigin,
  dev,
  dashboardOrigins,
  sentryOrigin,
}: {
  apiOrigin: string;
  dev: boolean;
  dashboardOrigins: string | undefined | null;
  sentryOrigin?: string | null;
}): Record<string, string> {
  return {
    "content-security-policy": buildCsp({ apiOrigin, dev, frameAncestors: previewFrameAncestors(dashboardOrigins), sentryOrigin }),
    "cache-control": "no-store",
    "x-robots-tag": "noindex, nofollow",
  };
}

/** Headers a request ends up with from `rules` (path matching is not simulated: `/:path*` rules only). */
export function resolveHeaders(rules: HeaderRule[], request: { query?: string[] }): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rule of rules) {
    if (rule.source !== "/:path*") continue;
    if (rule.missing?.some((condition) => request.query?.includes(condition.key))) continue;
    for (const { key, value } of rule.headers) result[key.toLowerCase()] = value;
  }
  return result;
}
