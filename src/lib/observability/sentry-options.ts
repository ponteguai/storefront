import { shouldReportEvent, type SentryRuntime } from "./report-filter";
import { scrubSentryBreadcrumb, scrubSentryEvent, scrubSentrySpan } from "./scrub";

export interface SentryEnv {
  /** Empty or missing: error tracking is off and nothing is initialised. */
  dsn?: string | undefined;
  environment?: string | undefined;
  /** The `version` of package.json (the same value on the server and in the browser). */
  release?: string | undefined;
  /** Share of server/edge requests traced (0-1). Anything else (missing, NaN, out of range) means 0. */
  tracesSampleRate?: string | undefined;
  nodeEnv?: string | undefined;
  /** Literal secrets (the frontend trust token) that must never appear in an event, whatever the field. */
  secrets?: ReadonlyArray<string | undefined>;
}

export function parseSampleRate(raw: string | undefined): number {
  const value = raw?.trim();
  if (!value) return 0;
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0 && rate <= 1 ? rate : 0;
}

/**
 * Options for `Sentry.init`, or null when the DSN is empty (local dev, tests, CI, e2e: nothing is initialised).
 *
 * Privacy (LGPD): no default PII, no session replay, no user, cookies, headers other than a short allowlist, bodies or
 * query strings, order tokens masked in URLs, breadcrumbs and transaction names. Only unexpected errors are reported.
 */
export function buildSentryOptions(env: SentryEnv, runtime: SentryRuntime) {
  const dsn = env.dsn?.trim();
  if (!dsn) return null;
  const secrets = (env.secrets ?? []).filter((secret): secret is string => !!secret?.trim()).map((secret) => secret.trim());

  return {
    dsn,
    environment: env.environment?.trim() || env.nodeEnv || "production",
    release: env.release?.trim() || undefined,
    sendDefaultPii: false,
    maxBreadcrumbs: 20,
    // The browser reports errors only, never replays. Servers may trace (default 0)
    ...(runtime === "browser" ? { replaysSessionSampleRate: 0, replaysOnErrorSampleRate: 0 } : { tracesSampleRate: parseSampleRate(env.tracesSampleRate) }),
    // No trace headers on outgoing calls: they would reach the platform API from the browser (CORS preflight) and vary
    // Next's fetch cache keys on the server
    tracePropagationTargets: [] as string[],
    beforeSend: <T extends object>(event: T, hint?: { originalException?: unknown }): T | null =>
      shouldReportEvent(event, hint?.originalException, runtime) ? scrubSentryEvent(event, secrets) : null,
    beforeSendTransaction: <T extends object>(event: T): T => scrubSentryEvent(event, secrets),
    beforeSendSpan: <T extends object>(span: T): T => scrubSentrySpan(span, secrets),
    beforeBreadcrumb: <T extends object>(crumb: T): T | null => scrubSentryBreadcrumb(crumb, secrets),
  };
}
