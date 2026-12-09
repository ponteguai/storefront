import type { NextConfig } from "next";
import { apiOriginFrom } from "./src/lib/security/csp";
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
  },
  images: {
    remotePatterns: imageHosts.map((hostname) => ({ protocol: "https" as const, hostname })),
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return buildHeaderRules({ apiOrigin, dev: isDev });
  },
};

export default nextConfig;
