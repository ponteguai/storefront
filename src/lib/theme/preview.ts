/** Query parameter the dashboard adds to open an unsaved design inside an iframe. */
export const PREVIEW_PARAM = "preview";

/**
 * Request header the proxy sets (and always overwrites/removes) with the validated preview token, so pages learn
 * about a preview without reading `searchParams` (which would make every store page dynamic).
 */
export const PREVIEW_HEADER = "x-storefront-preview";

/** The API accepts tokens up to 12000 characters; they are signed, URL-safe strings. */
const TOKEN_RE = /^[A-Za-z0-9._~-]{1,12000}$/;

/** Returns the token when it has a plausible shape, otherwise null (never forwarded anywhere). */
export function parsePreviewToken(value: string | null | undefined): string | null {
  return value && TOKEN_RE.test(value) ? value : null;
}

/** Adds `preview=<token>` to an internal path (query and hash aware). A null token returns the path unchanged. */
export function withPreview(path: string, token: string | null | undefined): string {
  if (!token) return path;
  const hashAt = path.indexOf("#");
  const hash = hashAt >= 0 ? path.slice(hashAt) : "";
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const queryAt = base.indexOf("?");
  const pathname = queryAt >= 0 ? base.slice(0, queryAt) : base;
  const params = new URLSearchParams(queryAt >= 0 ? base.slice(queryAt + 1) : "");
  params.set(PREVIEW_PARAM, token);
  return `${pathname}?${params.toString()}${hash}`;
}

export const PREVIEW_BANNER_TEXT = "Pré-visualização do design (não salvo)";
export const PREVIEW_EXPIRED_TEXT = "Link de pré-visualização expirado";

/**
 * The banner must not follow the store's theme: `.store-themed` re-points Tailwind's `white`/`gray` utilities to theme
 * colors, so `text-white` turns dark on dark themes. Literal colors (inline style) keep it readable on any theme.
 */
export const PREVIEW_BANNER_COLORS = { background: "#111827", color: "#ffffff" } as const;
