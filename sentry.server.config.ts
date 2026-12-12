import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry-options";

// Node.js runtime (pages, route handlers, the proxy). The DSN and the environment are the NEXT_PUBLIC_ ones, shared with the browser and read here too (no DSN: nothing is initialised).
const options = buildSentryOptions(
  {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
    nodeEnv: process.env.NODE_ENV,
    secrets: [process.env.FRONTEND_TRUST_TOKEN],
  },
  "server",
);

if (options) Sentry.init(options);
