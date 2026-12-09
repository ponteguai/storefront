import { z } from "zod";

export const FONT_PAIRS = ["modern-sans", "classic-serif", "humanist", "rounded", "elegant", "tech"] as const;
export const RADII = ["none", "sm", "md", "lg", "full"] as const;
export const DENSITIES = ["compact", "comfortable", "spacious"] as const;
export const HEADER_STYLES = ["left", "centered", "minimal"] as const;
export const HERO_STYLES = ["none", "banner", "split", "centered"] as const;
export const GRID_STYLES = ["grid-2", "grid-3", "grid-4", "list"] as const;
export const CARD_STYLES = ["flat", "bordered", "shadow", "overlay"] as const;
export const FOOTER_STYLES = ["simple", "columns"] as const;
export const SECTION_KEYS = ["featured", "about", "benefits", "contact"] as const;

export type SectionKey = (typeof SECTION_KEYS)[number];

export interface StoreTheme {
  version: 1;
  palette: { primary: string; accent: string | null; background: string; surface: string; text: string; muted: string | null };
  fontPair: (typeof FONT_PAIRS)[number];
  radius: (typeof RADII)[number];
  density: (typeof DENSITIES)[number];
  layout: {
    header: (typeof HEADER_STYLES)[number];
    hero: (typeof HERO_STYLES)[number];
    grid: (typeof GRID_STYLES)[number];
    card: (typeof CARD_STYLES)[number];
    footer: (typeof FOOTER_STYLES)[number];
  };
  hero: { headline: string; subheadline: string | null; ctaLabel: string };
  sections: SectionKey[];
  about: string | null;
  benefits: { title: string; text: string }[];
}

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((value) => value.toLowerCase());

/** Theme texts are plain text. Markup characters and control characters are dropped as a second line of defense. */
const plain = (max: number) =>
  z.string().transform((value) => value.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max));

const optionalPlain = (max: number) =>
  plain(max)
    .nullish()
    .transform((value) => value || null);

// A value outside the allowed list (e.g. added by a newer API) falls back to the default instead of dropping the theme
const choice = <const T extends readonly [string, ...string[]]>(values: T, fallback: T[number]) => z.enum(values).catch(fallback);

const themeSchema = z.object({
  version: z.literal(1),
  palette: z.object({
    primary: hex,
    accent: hex.nullish().transform((value) => value ?? null),
    background: hex,
    surface: hex,
    text: hex,
    muted: hex.nullish().transform((value) => value ?? null),
  }),
  fontPair: choice(FONT_PAIRS, "modern-sans"),
  radius: choice(RADII, "md"),
  density: choice(DENSITIES, "comfortable"),
  layout: z.object({
    header: choice(HEADER_STYLES, "left"),
    hero: choice(HERO_STYLES, "none"),
    grid: choice(GRID_STYLES, "grid-4"),
    card: choice(CARD_STYLES, "bordered"),
    footer: choice(FOOTER_STYLES, "simple"),
  }),
  hero: z.object({
    headline: plain(80),
    subheadline: optionalPlain(160),
    ctaLabel: plain(24),
  }),
  sections: z
    .array(z.string())
    .default([])
    .transform((values) => [...new Set(values.filter((value): value is SectionKey => (SECTION_KEYS as readonly string[]).includes(value)))]),
  about: optionalPlain(500),
  benefits: z
    .array(z.object({ title: plain(30), text: plain(80) }))
    .default([])
    .transform((items) => items.filter((item) => item.title.length > 0).slice(0, 4)),
});

/** Validates a theme coming from the API. Anything unusable yields null, i.e. the store's default look. */
export function parseStoreTheme(input: unknown): StoreTheme | null {
  if (input === null || input === undefined) return null;
  const result = themeSchema.safeParse(input);
  return result.success ? (result.data as StoreTheme) : null;
}
