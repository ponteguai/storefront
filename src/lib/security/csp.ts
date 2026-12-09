/** Dependency-free on purpose: imported by next.config.ts, the proxy and the app. */

/** Origins (`https://dashboard.example.com`) that may embed the preview. Anything that is not a plain http(s) origin is dropped. */
export function parseOrigins(raw: string | undefined | null): string[] {
  const origins: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const value = part.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      const plain = (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
      if (plain && !origins.includes(url.origin)) origins.push(url.origin);
    } catch {
      // not a URL
    }
  }
  return origins;
}

/** The `frame-ancestors` value of a preview response: this site plus the dashboard origins. */
export function previewFrameAncestors(dashboardOrigins: string | undefined | null): string {
  return ["'self'", ...parseOrigins(dashboardOrigins)].join(" ");
}

export function apiOriginFrom(url: string | undefined | null, fallback = "http://localhost:3001"): string {
  try {
    return new URL(url || fallback).origin;
  } catch {
    return fallback;
  }
}

export interface CspOptions {
  /** Origin of the public API (browsers call it directly). */
  apiOrigin: string;
  dev: boolean;
  /** Default `'none'`: nobody may frame the page. */
  frameAncestors?: string;
}

export function buildCsp({ apiOrigin, dev, frameAncestors = "'none'" }: CspOptions): string {
  return [
    "default-src 'self'",
    // Next.js hydration needs inline scripts; there is no third-party script anywhere
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Product images and logos are arbitrary https URLs chosen by each store
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}${dev ? " ws: wss:" : ""}`,
    `frame-ancestors ${frameAncestors}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}
