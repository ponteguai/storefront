import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import pkg from "./package.json";
import { apiOriginFrom, sentryOriginFromDsn } from "./src/lib/security/csp";
import { buildHeaderRules } from "./src/lib/security/headers";

const isDev = process.env.NODE_ENV !== "production";

const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const apiOrigin = apiOriginFrom(apiUrl);
try {
  new URL(apiUrl);
} catch {
  console.warn(`NEXT_PUBLIC_API_URL is not a valid URL (${apiUrl}); falling back to ${apiOrigin}`);
}
if (!isDev && !process.env.NEXT_PUBLIC_API_URL) {
  console.warn("NEXT_PUBLIC_API_URL is not set: browsers will try to reach the API at http://localhost:3001.");
}

// Ingest origin of the browser error tracker, allowed in the CSP `connect-src`. Empty DSN = error tracking off.
const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
const sentryOrigin = sentryOriginFromDsn(sentryDsn);
if (sentryDsn && !sentryOrigin) {
  console.warn("NEXT_PUBLIC_SENTRY_DSN is not a valid URL: browser error tracking is disabled.");
}

// Hostnames served through the next/image optimizer (e.g. your CDN). Everything else is rendered unoptimized.
const imageHosts = (process.env.IMAGE_OPTIMIZE_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter((host) => /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host));

const nextConfig: NextConfig = {
  // Self-contained server (.next/standalone) for the Docker image. Vercel builds its own serverless output and does not
  // use it, so it is skipped there (VERCEL=1 is set by the platform's build and runtime).
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    SF_IMAGE_HOSTS: imageHosts.join(","),
    // Same release on the server and in the browser: the version of package.json
    NEXT_PUBLIC_SENTRY_RELEASE: pkg.version,
  },
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ protocol: "https" as const, hostname })),
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return buildHeaderRules({ apiOrigin, dev: isDev, sentryOrigin });
  },
};

// Silent, no telemetry, no tunnel route. Source maps are uploaded (and removed from the build output) only when
// SENTRY_AUTH_TOKEN is set; without it the build works the same and nothing is sent to Sentry.
export default withSentryConfig(nextConfig, {
  org: "ponteguai",
  project: "storefront",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  release: { name: pkg.version },
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN, deleteSourcemapsAfterUpload: true },
});
