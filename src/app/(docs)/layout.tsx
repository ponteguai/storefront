import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/docs/components/footer";
import { Header } from "@/docs/components/header";
import { THEME_SCRIPT } from "@/docs/components/theme-script";
import { buildManualNavGroups, buildNavGroups } from "@/docs/lib/nav-groups";
import { siteConfig } from "@/docs/lib/site";
import "@/docs/docs.css";
import ogImage from "@/docs/assets/og-docs.png";

const OG_ALT = "Ponteguai: documentação da plataforma, com guias, API, MCP e manual do lojista.";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.siteUrl),
  title: { default: siteConfig.name, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  openGraph: { type: "website", siteName: siteConfig.name, images: [{ url: ogImage.src, width: 1200, height: 630, alt: OG_ALT }] },
  twitter: { card: "summary_large_image", images: [{ url: ogImage.src, alt: OG_ALT }] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

// Nested under the storefront's root layout (which owns <html> and <body>): the documentation is English, the manual
// (its own layout) sets pt-BR, and the theme class goes on <html> through the inline script, before first paint.
export default function DocsLayout({ children }: { children: ReactNode }) {
  const groups = buildNavGroups();
  return (
    <div lang="en" className="docs-root min-h-dvh font-sans antialiased">
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-sky-700 px-3 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Header groups={groups} manualGroups={buildManualNavGroups()} />
      <div id="main" tabIndex={-1} className="outline-none">
        {children}
      </div>
      <Footer />
    </div>
  );
}
