import { accentTheme, ensureContrastOn, luminance, mixColors, readableForeground } from "@/lib/format/color";
import type { StoreTheme } from "./schema";

export type CssVars = Record<`--${string}`, string>;

const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const HUMANIST = 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", "Segoe UI", source-sans-pro, sans-serif';
const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, Cambria, "Times New Roman", "Noto Serif", serif';

/** System font stacks only (no webfonts, no third-party requests). Headings may differ from body text. */
export const FONT_STACKS: Record<StoreTheme["fontPair"], { body: string; heading: string }> = {
  "modern-sans": { body: SANS, heading: SANS },
  "classic-serif": { body: SERIF, heading: SERIF },
  humanist: { body: HUMANIST, heading: HUMANIST },
  rounded: {
    body: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Nunito, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif',
    heading: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Nunito, "Arial Rounded MT Bold", "Arial Rounded MT", Calibri, source-sans-pro, sans-serif',
  },
  elegant: {
    body: HUMANIST,
    heading: '"Didot", "Bodoni MT", "Noto Serif Display", "URW Palladio L", P052, "Palatino Linotype", Georgia, serif',
  },
  tech: {
    body: SANS,
    heading: 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace',
  },
};

export const RADIUS_TOKENS: Record<StoreTheme["radius"], { control: string; card: string; button: string }> = {
  none: { control: "0px", card: "0px", button: "0px" },
  sm: { control: "4px", card: "4px", button: "4px" },
  md: { control: "8px", card: "8px", button: "8px" },
  lg: { control: "16px", card: "16px", button: "16px" },
  // Pill buttons and 24px cards; inputs stay at 12px so multi-line fields do not turn into ovals
  full: { control: "12px", card: "24px", button: "9999px" },
};

/** `comfortable` equals the default look of the storefront. */
export const DENSITY_TOKENS: Record<StoreTheme["density"], { gapSm: string; gap: string; pad: string; mainY: string; section: string }> = {
  compact: { gapSm: "0.5rem", gap: "0.75rem", pad: "0.5rem", mainY: "1rem", section: "1.5rem" },
  comfortable: { gapSm: "0.75rem", gap: "1rem", pad: "0.75rem", mainY: "1.5rem", section: "2.5rem" },
  spacious: { gapSm: "1.25rem", gap: "1.75rem", pad: "1rem", mainY: "2.5rem", section: "4rem" },
};

export const AA = 4.5;

/**
 * The CSS custom properties of a store. Without a theme only the accent trio is set (derived from `primaryColor`):
 * exactly today's look. With a theme, every color is also checked for WCAG AA against the real backgrounds.
 */
export function themeToCssVars(theme: StoreTheme | null, primaryColor: string | null | undefined): CssVars {
  if (!theme) {
    const accent = accentTheme(primaryColor);
    return { "--brand": accent.accent, "--brand-foreground": accent.foreground, "--brand-text": accent.text };
  }

  const { palette } = theme;
  const { primary, background, surface } = palette;
  const accent = palette.accent ?? primary;
  const surfaces = [background, surface];
  const darkSurface = (luminance(background) + luminance(surface)) / 2 < 0.35;
  const towardsInk = darkSurface ? "#ffffff" : "#000000";
  // The API already guarantees readable text; this keeps the storefront safe even if it ever does not
  const text = ensureContrastOn(palette.text, surfaces, AA, towardsInk);

  // `ink(x)`: x of the way from the surface to the text color (0 = surface, 1 = text)
  const ink = (amount: number) => mixColors(surface, text, amount);

  const muted = ensureContrastOn(palette.muted ?? ink(0.65), surfaces, AA, text);
  const soft = ensureContrastOn(ink(0.88), surfaces, AA, text);
  const font = FONT_STACKS[theme.fontPair];
  const radius = RADIUS_TOKENS[theme.radius];
  const density = DENSITY_TOKENS[theme.density];

  return {
    "--brand": primary,
    "--brand-foreground": readableForeground(primary),
    "--brand-text": ensureContrastOn(primary, surfaces, AA, towardsInk),
    "--sf-accent": accent,
    "--sf-accent-foreground": readableForeground(accent),
    "--sf-bg": background,
    "--sf-surface": surface,
    "--sf-text": text,
    "--sf-text-soft": soft,
    "--sf-muted": muted,
    "--sf-faint": ink(0.5),
    // Decorative dividers vs. control outlines (the latter need 3:1 against the surface)
    "--sf-border": ink(0.14),
    "--sf-border-strong": ensureContrastOn(ink(0.45), [surface], 3, text),
    "--sf-tint": ink(0.07),
    "--sf-tint-soft": ink(0.035),
    "--sf-danger": ensureContrastOn("#dc2626", surfaces, AA, towardsInk),
    "--sf-success": ensureContrastOn("#15803d", surfaces, AA, towardsInk),
    "--sf-font-body": font.body,
    "--sf-font-heading": font.heading,
    "--sf-radius-control": radius.control,
    "--sf-radius-card": radius.card,
    "--sf-radius-button": radius.button,
    "--sf-gap-sm": density.gapSm,
    "--sf-gap": density.gap,
    "--sf-pad": density.pad,
    "--sf-main-y": density.mainY,
    "--sf-section": density.section,
  };
}

/** The layout variants in effect: a store without a theme keeps the classic layout. */
export interface ResolvedLayout {
  header: StoreTheme["layout"]["header"];
  hero: StoreTheme["layout"]["hero"];
  grid: StoreTheme["layout"]["grid"];
  card: StoreTheme["layout"]["card"];
  footer: StoreTheme["layout"]["footer"];
}

export const DEFAULT_LAYOUT: ResolvedLayout = { header: "left", hero: "none", grid: "grid-4", card: "bordered", footer: "simple" };

export const layoutOf = (theme: StoreTheme | null): ResolvedLayout => theme?.layout ?? DEFAULT_LAYOUT;

/** Responsive column classes per grid variant (`grid-4` is the original grid). */
export const GRID_CLASSES: Record<StoreTheme["layout"]["grid"], string> = {
  "grid-2": "grid-cols-1 min-[420px]:grid-cols-2",
  "grid-3": "grid-cols-2 md:grid-cols-3",
  "grid-4": "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
  list: "grid-cols-1",
};
