import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { StoreFooter } from "@/components/store/footer";
import { StoreHeader } from "@/components/store/header";
import { LoadError } from "@/components/store/load-error";
import { StoreProvider } from "@/components/store/store-provider";
import { TestModeBanner } from "@/components/store/test-mode";
import { PreviewBanner } from "@/components/theme/preview-banner";
import { PreviewNotice } from "@/components/theme/preview-notice";
import { getPreview, getRequestOrigin, getStoreContext, loadProfile, resolveTheme } from "@/lib/server/store";
import { platformLegalHref } from "@/lib/legal/links";
import { describeStore } from "@/lib/seo";
import { TEST_MODE_ROBOTS } from "@/lib/test-mode";
import { layoutOf, themeToCssVars } from "@/lib/theme/tokens";
import { cn } from "@/lib/utils";

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const ctx = await getStoreContext((await params).slug);
  const result = await loadProfile(ctx.slug);
  if (!result.ok) return { title: "Loja", robots: { index: false } };

  const profile = result.data;
  const description = describeStore(profile.description, profile.name);
  return {
    metadataBase: new URL(await getRequestOrigin()),
    title: { default: profile.name, template: `%s | ${profile.name}` },
    description,
    // A design preview is never indexed, nor is a store in test mode (no real orders: nothing worth showing in search)
    ...((await getPreview(ctx.slug)) || profile.testMode ? { robots: TEST_MODE_ROBOTS } : {}),
    openGraph: {
      type: "website",
      siteName: profile.name,
      title: profile.name,
      description,
      locale: "pt_BR",
      ...(profile.logoUrl ? { images: [{ url: profile.logoUrl }] } : {}),
    },
    twitter: { card: "summary", title: profile.name, description },
  };
}

export async function generateViewport({ params }: Pick<Props, "params">): Promise<Viewport> {
  const ctx = await getStoreContext((await params).slug);
  const result = await loadProfile(ctx.slug);
  if (!result.ok) return {};
  const theme = await resolveTheme(ctx.slug, result.data.theme);
  return { themeColor: themeToCssVars(theme, result.data.primaryColor)["--brand"] };
}

export default async function StoreLayout({ children, params }: Props) {
  const ctx = await getStoreContext((await params).slug);
  const result = await loadProfile(ctx.slug);

  if (!result.ok && result.reason === "not_found") notFound();
  if (!result.ok) {
    return (
      <div className="mx-auto max-w-6xl px-4">
        <LoadError retryAfterSeconds={result.retryAfterSeconds} />
      </div>
    );
  }

  const profile = result.data;
  const preview = await getPreview(ctx.slug);
  const theme = await resolveTheme(ctx.slug, profile.theme);
  const layout = layoutOf(theme);
  // Colors are validated #rrggbb values and fixed font stacks (see lib/theme), set as CSS variables, never as raw markup
  const style = themeToCssVars(theme, profile.primaryColor) as React.CSSProperties;

  return (
    <div style={style} className={cn("flex min-h-dvh flex-col", theme && "store-themed")}>
      <StoreProvider value={{ slug: ctx.slug, mode: ctx.mode, preview: ctx.preview, name: profile.name, contactPhone: profile.contactPhone, contactEmail: profile.contactEmail, testMode: profile.testMode, onlinePayments: profile.onlinePayments, privacyHref: platformLegalHref(ctx.mode, "privacidade") }}>
        <a
          href="#conteudo"
          className="sr-only z-40 rounded bg-white px-3 py-2 text-sm font-semibold text-gray-900 focus:not-sr-only focus:absolute focus:left-2 focus:top-2"
        >
          Ir para o conteúdo
        </a>
        {profile.testMode ? <TestModeBanner /> : null}
        <div className="sticky top-0 z-30">
          {preview?.status === "ok" ? <PreviewBanner /> : null}
          <StoreHeader profile={profile} ctx={ctx} variant={layout.header} />
        </div>
        {preview && preview.status !== "ok" ? <PreviewNotice kind={preview.status} /> : null}
        <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-4 py-[var(--sf-main-y)]">
          {children}
        </main>
        <StoreFooter profile={profile} ctx={ctx} variant={layout.footer} />
      </StoreProvider>
    </div>
  );
}
