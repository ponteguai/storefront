import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry-options";

// Browser. NEXT_PUBLIC_* are inlined at BUILD time, so each variable is read literally (never through a dynamic key).
// Empty NEXT_PUBLIC_SENTRY_DSN = nothing is initialised.
const options = buildSentryOptions(
  {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    nodeEnv: process.env.NODE_ENV,
  },
  "browser",
);

if (options) Sentry.init(options);

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
