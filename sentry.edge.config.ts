import * as Sentry from "@sentry/nextjs";
import { buildSentryOptions } from "@/lib/observability/sentry-options";

// Edge runtime (nothing here runs on it today: the proxy uses Node.js). Same settings as the server.
const options = buildSentryOptions(
  {
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
    nodeEnv: process.env.NODE_ENV,
    secrets: [process.env.FRONTEND_TRUST_TOKEN],
  },
  "edge",
);

if (options) Sentry.init(options);
