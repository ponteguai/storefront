# syntax=docker/dockerfile:1.7

# ---- Ponteguai storefront ---------------------------------------------------------------------------------------
# Build:  docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t ponteguai-storefront .
# Run:    docker run -p 3000:3000 -e API_URL=http://api:3001 -e PLATFORM_DOMAIN=loja.example.com ponteguai-storefront
#
# NEXT_PUBLIC_API_URL is inlined into the browser bundle and the CSP at BUILD time: the image only works against the
# API origin it was built for. NEXT_PUBLIC_SENTRY_DSN / NEXT_PUBLIC_SENTRY_ENVIRONMENT are inlined the same way and serve
# the server, the edge and the browser (empty = no error tracking). API_URL, PLATFORM_DOMAIN, DASHBOARD_ORIGINS,
# DEV_STORE_SLUG and SENTRY_TRACES_SAMPLE_RATE are read at runtime.

# Keep in sync with "packageManager" in package.json
ARG PNPM_VERSION=12.5.1

# Literal tags (no ARG interpolation) so Dependabot can update the base image
FROM node:22-alpine AS base
ARG PNPM_VERSION
# libc6-compat: prebuilt native binaries (sharp, lightningcss) expect glibc symbols
RUN apk add --no-cache libc6-compat && npm install -g pnpm@${PNPM_VERSION}
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build time only (see the note at the top)
ARG NEXT_PUBLIC_API_URL
ARG IMAGE_OPTIMIZE_HOSTS
# Public documentation site (served at the platform root): its canonical URL, the public MCP URL shown in the examples
# and the security contact link are baked into the prerendered pages
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_MCP_BASE_URL
ARG NEXT_PUBLIC_SECURITY_CONTACT_URL
# Browser error tracking (empty = off); the DSN's host is added to the CSP connect-src
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    IMAGE_OPTIMIZE_HOSTS=${IMAGE_OPTIMIZE_HOSTS} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_MCP_BASE_URL=${NEXT_PUBLIC_MCP_BASE_URL} \
    NEXT_PUBLIC_SECURITY_CONTACT_URL=${NEXT_PUBLIC_SECURITY_CONTACT_URL} \
    NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} \
    NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT}
# Source map upload: pass the token as a BuildKit secret so it never lands in an image layer or the build args, e.g.
#   docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN ...
# Without the secret the build skips the upload and works the same.
RUN --mount=type=secret,id=sentry_auth_token \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" pnpm build

FROM node:22-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs
WORKDIR /app

# `output: "standalone"` traces only what the server needs; static assets and public/ are copied next to it
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000

# /api/health bypasses the host-resolving proxy and never calls the platform API
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
