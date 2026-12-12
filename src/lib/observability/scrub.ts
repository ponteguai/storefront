/**
 * Last line of defence before anything leaves the process or the browser for the error tracker (LGPD: buyers type their
 * name, e-mail, phone and delivery address, and the order tracking URL `/pedido/<token>` is a secret). Dependency-free
 * and runtime-neutral (Node, edge, browser). Mirrors the API's `scrubSentryEvent`.
 */

export const FILTERED = "[Filtered]";
export const TOKEN_PLACEHOLDER = "[token]";

const MAX_STRING_LENGTH = 2_000;
const MAX_DEPTH = 6;

// Keys whose values are credentials or personal data, matched on the lower-cased key. Short words (cep, cpf) only match
// as a whole word so that "exception" or "concept" are not masked.
const SENSITIVE_KEY =
  /(authorization|cookie|password|passwd|secret|token|api[-_]?key|signature|credential|session|jwt|bearer|dsn|e-?mail|phone|telefone|celular|whatsapp|address|endereco|postal|street|buyer|customer|frontend|forwarded|(?:^|[^a-z])(?:cep|cpf|cnpj)(?:[^a-z]|$))/i;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PATTERNS: Array<[RegExp, string]> = [
  [/data:[a-z0-9.+/-]+;base64,[A-Za-z0-9+/=_-]{16,}/gi, "data:[Filtered];base64,[Filtered]"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, `Bearer ${FILTERED}`],
  [/\bBasic\s+[A-Za-z0-9+/=]{8,}/g, `Basic ${FILTERED}`],
  [/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{3,}/g, FILTERED],
  // user:password@host
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]*:[^\s/@]+@/gi, `$1${FILTERED}@`],
  // The order token lives in the path: /pedido/<token>, /<slug>/pedido/<token>, API /v1/public/orders/<token>[/payment-link]
  [/(\/(?:pedido|orders)\/)[^/?#\s"'<>)]+/gi, `$1${TOKEN_PLACEHOLDER}`],
  // Whole query strings (order and preview tokens, search terms): only the fact that there was one is kept
  [/\?[\w.~%[\]-]+=[^\s"'#<>]*/g, "?[query]"],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/g, FILTERED],
];

// Opaque ids (order, preview and trust tokens) are long runs of URL-safe characters with at least one digit
const OPAQUE_RUN = /(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{32,}/g;

/** Removes secrets and personal data from free text. `secrets` are literal values (e.g. the trust token) to blank out. */
export function scrubString(input: string, secrets: readonly string[] = []): string {
  let text = input.length > MAX_STRING_LENGTH * 4 ? input.slice(0, MAX_STRING_LENGTH * 4) : input;
  for (const secret of secrets) if (secret.length >= 8) text = text.split(secret).join(FILTERED);
  for (const [pattern, replacement] of PATTERNS) text = text.replace(pattern, replacement);
  text = text.replace(OPAQUE_RUN, (match) => (UUID.test(match) ? match : FILTERED));
  return text.length > MAX_STRING_LENGTH ? `${text.slice(0, MAX_STRING_LENGTH)}...[truncated]` : text;
}

/** A URL reduced to origin (when absolute) and path: no credentials, query string or fragment, tokens masked. */
export function scrubUrl(url: string, secrets: readonly string[] = []): string {
  try {
    const parsed = new URL(url, "http://relative.invalid");
    const absolute = /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//");
    return scrubString(`${absolute ? `${parsed.protocol}//${parsed.host}` : ""}${parsed.pathname}`, secrets);
  } catch {
    return "(unparseable)";
  }
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose => (value !== null && typeof value === "object" ? (value as Loose) : {});
const list = (value: unknown): Loose[] => (Array.isArray(value) ? value.map(record) : []);

const URL_KEY = /^(url|from|to|http\.url|url\.full|http\.target|url\.path)$/i;

/** Copy of `value` that is safe to send: sensitive keys masked, strings scrubbed, depth and size bounded. Never throws. */
export function scrubDeep(value: unknown, secrets: readonly string[] = [], depth = 0, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string") return scrubString(value, secrets);
  if (value === null || typeof value !== "object") return typeof value === "function" || typeof value === "symbol" ? undefined : value;
  if (seen.has(value)) return "[circular]";
  if (depth >= MAX_DEPTH) return "[truncated]";
  seen.add(value);
  if (value instanceof Error) return { name: value.name, message: scrubString(value.message, secrets) };
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => scrubDeep(item, secrets, depth + 1, seen));
  const result: Loose = {};
  for (const [key, item] of Object.entries(value as Loose).slice(0, 100)) {
    if (SENSITIVE_KEY.test(key)) result[key] = FILTERED;
    else result[key] = typeof item === "string" && URL_KEY.test(key) ? scrubUrl(item, secrets) : scrubDeep(item, secrets, depth + 1, seen);
  }
  return result;
}

// Headers that may stay. Everything else (cookies, Authorization, X-Frontend-Token, X-Client-Ip, Referer, ...) is dropped.
const KEPT_HEADERS = /^(user-agent|content-type|x-request-id)$/i;

export function scrubSentrySpan<T extends object>(span: T, secrets: readonly string[] = []): T {
  const source = span as Loose;
  const clean: Loose = { ...source };
  for (const key of ["description", "name"] as const) {
    const value = source[key];
    if (typeof value === "string") clean[key] = scrubString(value, secrets);
  }
  if (source.data) clean.data = scrubDeep(source.data, secrets);
  return clean as T;
}

export function scrubSentryBreadcrumb<T extends object>(crumb: T, secrets: readonly string[] = []): T | null {
  const source = crumb as Loose;
  // Console output may contain anything the application logged
  if (source.category === "console") return null;
  const clean: Loose = { ...source };
  if (typeof source.message === "string") clean.message = scrubString(source.message, secrets);
  if (source.data) clean.data = scrubDeep(source.data, secrets);
  return clean as T;
}

/** Drops bodies, cookies, query strings and personal data from an error or transaction event; keeps method and path. */
export function scrubSentryEvent<T extends object>(event: T, secrets: readonly string[] = []): T {
  const source = event as Loose;
  const clean: Loose = { ...source };

  if (source.request) {
    const request = record(source.request);
    clean.request = {
      method: request.method,
      url: typeof request.url === "string" ? scrubUrl(request.url, secrets) : undefined,
      headers: request.headers
        ? Object.fromEntries(
            Object.entries(record(request.headers))
              .filter(([name]) => KEPT_HEADERS.test(name))
              .map(([name, value]) => [name, scrubDeep(value, secrets)]),
          )
        : undefined,
    };
  }
  delete clean.user;
  for (const key of ["message", "transaction", "culprit"] as const) {
    const value = source[key];
    if (typeof value === "string") clean[key] = scrubString(value, secrets);
  }

  const exception = record(source.exception);
  if (Array.isArray(exception.values)) {
    clean.exception = {
      ...exception,
      values: list(exception.values).map((item) => {
        const stacktrace = record(item.stacktrace);
        // Local variables of a frame can hold anything the user typed
        const frames = list(stacktrace.frames).map(({ vars: _vars, ...rest }) => rest);
        return {
          ...item,
          value: typeof item.value === "string" ? scrubString(item.value, secrets) : item.value,
          mechanism: item.mechanism ? scrubDeep(item.mechanism, secrets) : undefined,
          stacktrace: item.stacktrace ? { ...stacktrace, frames } : undefined,
        };
      }),
    };
  }
  for (const key of ["extra", "contexts", "tags"] as const) if (source[key]) clean[key] = scrubDeep(source[key], secrets);

  const wrapped = record(source.breadcrumbs);
  const crumbs = Array.isArray(source.breadcrumbs) ? source.breadcrumbs : Array.isArray(wrapped.values) ? wrapped.values : null;
  if (crumbs) {
    const kept = crumbs.map((crumb) => scrubSentryBreadcrumb(record(crumb), secrets)).filter((crumb) => crumb !== null);
    clean.breadcrumbs = Array.isArray(source.breadcrumbs) ? kept : { ...wrapped, values: kept };
  }
  if (Array.isArray(source.spans)) clean.spans = source.spans.map((span) => scrubSentrySpan(record(span), secrets));
  return clean as T;
}
