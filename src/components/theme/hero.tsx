import Image from "next/image";
import type { StoreProfile } from "@/lib/api/schemas";
import type { HeroContent } from "@/lib/theme/sections";
import { cn } from "@/lib/utils";

/** In-page link to the catalog (`#produtos`): works without JavaScript and keeps a preview token untouched. */
export const CATALOG_ANCHOR = "#produtos";

const CTA_PRIMARY = "bg-brand text-brand-foreground hover:brightness-110";
const CTA_INVERSE = "bg-[var(--brand-foreground)] text-[var(--brand)] hover:brightness-95";

function Cta({ label, inverse = false }: { label: string; inverse?: boolean }) {
  return (
    <a
      href={CATALOG_ANCHOR}
      className={cn(
        "inline-flex min-h-12 items-center justify-center rounded-[var(--sf-radius-button)] px-6 text-base font-semibold transition",
        inverse ? CTA_INVERSE : CTA_PRIMARY,
      )}
    >
      {label}
    </a>
  );
}

function Logo({ profile, className }: { profile: StoreProfile; className: string }) {
  return profile.logoUrl ? <Image src={profile.logoUrl} alt="" width={160} height={64} unoptimized className={className} /> : null;
}

/**
 * Hero of the home page. There is no hero image in the data: it is composed from the logo, brand color blocks and
 * typography. All texts come from the theme and are rendered as plain text.
 */
export function Hero({ hero, profile }: { hero: HeroContent; profile: StoreProfile }) {
  const title = (
    <h1 id="hero-title" className="font-heading text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
      {hero.headline}
    </h1>
  );
  const sub = hero.subheadline ? <p className="mt-3 max-w-xl text-base opacity-90 sm:text-lg">{hero.subheadline}</p> : null;

  if (hero.style === "banner") {
    return (
      <section aria-labelledby="hero-title" data-hero="banner" className="relative overflow-hidden rounded-xl bg-brand text-brand-foreground">
        {/* Decorative accent shapes sit beyond the text column (max-w-xl) so they never reduce text contrast */}
        <div aria-hidden className="absolute -right-32 -top-16 hidden size-64 rounded-full bg-[var(--sf-accent,var(--brand))] opacity-40 md:block" />
        <div aria-hidden className="absolute -bottom-28 -right-10 hidden size-56 rounded-full bg-[var(--sf-accent,var(--brand))] opacity-25 md:block" />
        <div className="relative max-w-xl px-6 py-[calc(var(--sf-section)+1rem)] sm:px-12">
          <Logo profile={profile} className="mb-4 h-12 w-auto max-w-40 rounded bg-white p-1 object-contain" />
          {title}
          {sub}
          <div className="mt-6">
            <Cta label={hero.ctaLabel} inverse />
          </div>
        </div>
      </section>
    );
  }

  if (hero.style === "split") {
    return (
      <section aria-labelledby="hero-title" data-hero="split" className="grid items-stretch gap-[var(--sf-gap)] md:grid-cols-2">
        <div className="flex flex-col justify-center py-[var(--sf-section)] pr-2 text-gray-950">
          {title}
          {sub}
          <div className="mt-6">
            <Cta label={hero.ctaLabel} />
          </div>
        </div>
        <div className="relative grid min-h-48 place-items-center overflow-hidden rounded-xl bg-brand text-brand-foreground">
          <div aria-hidden className="absolute -left-10 -top-10 size-40 rounded-full bg-[var(--sf-accent,var(--brand))] opacity-40" />
          <div aria-hidden className="absolute -bottom-12 -right-8 size-52 rounded-full bg-[var(--sf-accent,var(--brand))] opacity-30" />
          {profile.logoUrl ? (
            <Logo profile={profile} className="relative h-20 w-auto max-w-56 rounded bg-white p-2 object-contain" />
          ) : (
            <span aria-hidden className="font-heading relative text-7xl font-bold sm:text-8xl">
              {Array.from(profile.name.trim())[0]?.toUpperCase() ?? ""}
            </span>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="hero-title" data-hero="centered" className="flex flex-col items-center rounded-xl bg-gray-100 px-6 py-[calc(var(--sf-section)+0.5rem)] text-center text-gray-950">
      <Logo profile={profile} className="mb-4 h-14 w-auto max-w-48 object-contain" />
      <span aria-hidden className="mb-4 h-1 w-16 rounded-full bg-[var(--sf-accent,var(--brand))]" />
      {title}
      {sub}
      <div className="mt-6">
        <Cta label={hero.ctaLabel} />
      </div>
    </section>
  );
}
