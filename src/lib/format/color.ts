const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Accepts only `#rrggbb`; returns it lowercased, otherwise null. Nothing else may reach a style attribute. */
export function parseHexColor(value: string | null | undefined): string | null {
  return value && HEX_RE.test(value) ? value.toLowerCase() : null;
}

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)) as Rgb;
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG relative luminance of a `#rrggbb` color. */
export function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Linear blend in sRGB: `amount` 0 returns `from`, 1 returns `to`. */
export function mixColors(from: string, to: string, amount: number): string {
  const a = toRgb(from);
  const b = toRgb(to);
  return toHex(a.map((channel, index) => channel + ((b[index] as number) - channel) * amount) as Rgb);
}

/**
 * Moves `color` toward `target` just enough to reach `minRatio` against every background (the worst one counts).
 * Falls back to `target` itself when the ratio cannot be reached.
 */
export function ensureContrastOn(color: string, backgrounds: string[], minRatio: number, target: string): string {
  const worst = (candidate: string) => Math.min(...backgrounds.map((background) => contrastRatio(candidate, background)));
  if (worst(color) >= minRatio) return color;
  for (let step = 1; step <= 20; step += 1) {
    const candidate = mixColors(color, target, step * 0.05);
    if (worst(candidate) >= minRatio) return candidate;
  }
  return target;
}

const WHITE = "#ffffff";
// Pure black (not a softer ink) is the only dark that reaches 4.5:1 on every mid-tone brand color
const BLACK = "#000000";

/** The text color (white or black) that reads best on `background`. */
export function readableForeground(background: string): string {
  return contrastRatio(background, WHITE) >= contrastRatio(background, BLACK) ? WHITE : BLACK;
}

/** Darkens `color` just enough to reach `minRatio` against `background`, for brand-colored text and links. */
export function ensureContrast(color: string, background = WHITE, minRatio = 4.5): string {
  if (contrastRatio(color, background) >= minRatio) return color;
  const rgb = toRgb(color);
  for (let step = 1; step <= 20; step += 1) {
    const factor = 1 - step * 0.05;
    const candidate = toHex(rgb.map((channel) => channel * factor) as Rgb);
    if (contrastRatio(candidate, background) >= minRatio) return candidate;
  }
  return BLACK;
}

export interface AccentTheme {
  accent: string;
  foreground: string;
  text: string;
}

export const DEFAULT_ACCENT = "#1d4ed8";

/** CSS custom properties for a store's brand color. The input is validated: anything else falls back to the default. */
export function accentTheme(primaryColor: string | null | undefined): AccentTheme {
  const accent = parseHexColor(primaryColor) ?? DEFAULT_ACCENT;
  return { accent, foreground: readableForeground(accent), text: ensureContrast(accent) };
}
