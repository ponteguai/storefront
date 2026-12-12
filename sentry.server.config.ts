import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry-options";

// Node.js runtime (pages, route handlers, the proxy). Runtime env: SENTRY_DSN empty = nothing is initialised.
const options = buildSentryOptions(
  {
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
    nodeEnv: process.env.NODE_ENV,
    secrets: [process.env.FRONTEND_TRUST_TOKEN],
  },
  "server",
);

if (options) Sentry.init(options);
