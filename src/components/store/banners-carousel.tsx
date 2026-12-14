"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { StoreBanner } from "@/lib/api/schemas";
import { cn } from "@/lib/utils";

/** A banner whose internal link was already turned into an address of this store (the server knows the store mode). */
export type ResolvedBanner = Omit<StoreBanner, "link"> & { link: { href: string; external: boolean } | null };

const AUTOPLAY_MS = 6500;

function BannerPicture({ banner, first }: { banner: ResolvedBanner; first: boolean }) {
  // The picture is decorative when the banner draws its own text over it; otherwise it carries the message
  const decorative = banner.title !== null;
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={banner.imageUrl} />
      {/* Tenant pictures come from any https host: a plain <img> avoids proxying them through the image optimizer */}
      <img
        src={banner.mobileImageUrl ?? banner.imageUrl}
        alt={decorative ? "" : banner.alt}
        loading={first ? "eager" : "lazy"}
        fetchPriority={first ? "high" : undefined}
        decoding="async"
        referrerPolicy="no-referrer"
        className="absolute inset-0 size-full object-cover"
      />
    </picture>
  );
}

function BannerLink({ banner, active, className, children }: { banner: ResolvedBanner; active: boolean; className: string; children: React.ReactNode }) {
  if (!banner.link) return <div className={className}>{children}</div>;
  const external = banner.link.external ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <Link href={banner.link.href} prefetch={false} tabIndex={active ? undefined : -1} className={className} {...external}>
      {children}
    </Link>
  );
}

function Slide({ banner, active, first }: { banner: ResolvedBanner; active: boolean; first: boolean }) {
  const frame = "relative block min-h-[24rem] w-full overflow-hidden bg-gray-900 md:min-h-[20rem] lg:min-h-[24rem]";
  const hasText = banner.title !== null;

  // The picture already says everything: the whole banner is the link (or just a picture)
  if (!hasText) {
    return (
      <BannerLink banner={banner} active={active} className={frame}>
        <BannerPicture banner={banner} first={first} />
      </BannerLink>
    );
  }

  const light = banner.tone === "light";
  const left = banner.position === "left";
  // A link without a button label makes the whole banner the link; with a label, only the button is
  const wholeIsLink = banner.link !== null && banner.ctaLabel === null;
  const content = (
    <>
      <BannerPicture banner={banner} first={first} />
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 bg-gradient-to-t",
          light ? "from-white/95 via-white/60 to-transparent" : "from-black/85 via-black/45 to-transparent",
          left ? "md:bg-gradient-to-r" : "md:bg-gradient-to-l",
          light ? "md:from-white/90 md:via-white/45 md:to-transparent" : "md:from-black/80 md:via-black/40 md:to-transparent",
        )}
      />
      <div className="relative mx-auto flex min-h-[inherit] max-w-6xl items-end px-4 pb-12 pt-8 sm:px-6 md:items-center md:pb-8">
        <div className={cn("w-full text-center md:w-5/12 md:max-w-sm md:text-left", left ? "md:mr-auto" : "md:ml-auto", light ? "text-gray-950" : "text-white")}>
          <h2 className="font-heading text-3xl font-bold leading-tight sm:text-4xl md:text-3xl lg:text-4xl">{banner.title}</h2>
          {banner.text ? <p className={cn("mt-3 text-sm sm:text-base", light ? "text-gray-800" : "text-gray-100")}>{banner.text}</p> : null}
          {banner.link && banner.ctaLabel ? (
            <BannerLink
              banner={banner}
              active={active}
              className={cn(
                "mt-5 inline-flex min-h-12 items-center justify-center rounded-[var(--sf-radius-button)] px-6 text-base font-semibold transition hover:brightness-110",
                light ? "bg-gray-950 text-white" : "bg-white text-gray-950",
              )}
            >
              {banner.ctaLabel}
            </BannerLink>
          ) : null}
        </div>
      </div>
    </>
  );

  return wholeIsLink ? (
    <BannerLink banner={banner} active={active} className={frame}>
      {content}
    </BannerLink>
  ) : (
    <div className={frame}>{content}</div>
  );
}

/**
 * The store's banners at the top of the home page. Native scroll-snap does the sliding (swipe and keyboard scrolling just
 * work); the buttons, dots and autoplay only move the same scroller. Autoplay stops on hover, focus, a hidden tab, the
 * pause button and for people who prefer reduced motion. A single banner has no controls.
 */
export function BannersCarousel({ banners }: { banners: readonly ResolvedBanner[] }) {
  const track = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = banners.length;
  const running = count > 1 && !paused && !engaged && !reduced;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const goTo = useCallback(
    (to: number) => {
      const element = track.current;
      if (!element || count === 0) return;
      element.scrollTo({ left: ((to + count) % count) * element.clientWidth, behavior: reduced ? "auto" : "smooth" });
    },
    [count, reduced],
  );

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (!document.hidden) goTo(current.current + 1);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [running, goTo]);

  const onScroll = () => {
    const element = track.current;
    if (!element || element.clientWidth === 0) return;
    const next = Math.round(element.scrollLeft / element.clientWidth);
    current.current = next;
    setIndex(next);
  };

  if (count === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Destaques da loja"
      className="relative -mx-4 overflow-hidden sm:-mx-6 lg:mx-0 lg:rounded-xl"
      onMouseEnter={() => setEngaged(true)}
      onMouseLeave={() => setEngaged(false)}
      onFocus={() => setEngaged(true)}
      onBlur={() => setEngaged(false)}
    >
      <div ref={track} onScroll={onScroll} className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {banners.map((banner, position) => (
          <div
            key={banner.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} de ${count}`}
            aria-hidden={position === index ? undefined : true}
            className="relative min-w-full snap-center"
          >
            <Slide banner={banner} active={position === index} first={position === 0} />
          </div>
        ))}
      </div>

      {count > 1 ? (
        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3">
          <button type="button" onClick={() => goTo(index - 1)} aria-label="Destaque anterior" className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65">
            <ChevronLeft aria-hidden className="size-5" />
          </button>
          <div className="flex items-center gap-2">
            {banners.map((banner, position) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => goTo(position)}
                aria-label={`Ir para o destaque ${position + 1}`}
                aria-current={position === index ? "true" : undefined}
                className={cn("h-2 rounded-full transition-all", position === index ? "w-6 bg-white" : "w-2 bg-white/60 hover:bg-white/85")}
              />
            ))}
          </div>
          <button type="button" onClick={() => goTo(index + 1)} aria-label="Próximo destaque" className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65">
            <ChevronRight aria-hidden className="size-5" />
          </button>
          {!reduced ? (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? "Retomar a troca automática" : "Pausar a troca automática"}
              className="flex size-9 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65"
            >
              {paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
