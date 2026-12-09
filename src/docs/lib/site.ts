const trim = (value: string | undefined, fallback: string): string => (value && value.trim() !== "" ? value.trim().replace(/\/+$/, "") : fallback);

const platformDomain = process.env.PLATFORM_DOMAIN?.trim();

export const siteConfig = {
  name: "Ponteguai Developers",
  description: "Documentation for building storefronts on the Ponteguai public API and using the MCP server with AI assistants.",
  /** Base URL used in the interactive reference and as the placeholder of the examples. */
  apiBaseUrl: trim(process.env.NEXT_PUBLIC_API_BASE_URL, trim(process.env.NEXT_PUBLIC_API_URL, "https://api.example.com")),
  mcpBaseUrl: trim(process.env.NEXT_PUBLIC_MCP_BASE_URL, "https://mcp.example.com"),
  /** Read at build time: static pages, the sitemap and the canonical metadata embed it. */
  siteUrl: trim(process.env.NEXT_PUBLIC_SITE_URL, platformDomain ? `https://${platformDomain}` : "http://localhost:3002"),
  securityContactUrl: process.env.NEXT_PUBLIC_SECURITY_CONTACT_URL?.trim() ?? "",
} as const;
