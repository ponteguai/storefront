# Ponteguai Storefront — Copilot instructions

`ponteguai-storefront` is the public, multi-tenant storefront of Ponteguai (Next.js 16 App Router, React 19, Tailwind 4, strict TypeScript, zod, vitest): host-based store resolution (platform path mode and verified custom domains), catalog, product pages, cart, checkout with delivery address, order tracking, SEO, store themes and design previews. It serves **tenants' stores to anonymous buyers**, so security, performance and accessibility matter more than features. The API (`ponteguai-api`) is the source of truth; this project never changes it. The same app also serves the platform's **public documentation site** (developer guides, the pt-BR store-owner manual, the public API reference) at the root of the platform host: `src/docs`, `src/app/(docs)`, `content/` (see "Documentation site" below).

Read the [README](../README.md) (host resolution, why buyer actions go straight to the API, trusted-frontend headers, themes) before larger changes.

## Architecture and placement

| What it does | Where it goes |
|---|---|
| Host classification, store resolution, caches | `src/proxy.ts` (Next 16 proxy; never create `middleware.ts`) + `src/lib/tenancy/` |
| Pages | the single internal route tree `src/app/s/[slug]/...` — `/s/` URLs are never produced or reachable from outside |
| Building any link | `storeHref(ctx, path)` / `useStore().href` — never hard-code `/s/...` or a slug prefix |
| API client, error mapping | `src/lib/api/` |
| Cart, checkout, formatting | `src/lib/cart`, `src/lib/checkout`, `src/lib/format` |
| Themes and previews | `src/lib/theme`, `src/components/theme` |
| Security headers, CSP, trusted headers | `src/lib/security`, `src/lib/api/trusted-headers.ts` |
| UI | `src/components/{cart,order,store,theme,ui}` |
| Documentation site: routes / engine / content / scripts / tests | `src/app/(docs)/`, `src/docs/{lib,components}`, `content/`, `scripts/docs/`, `src/docs/tests/` |

- **Buyer actions (quote, checkout, tracking, payment link) go from the browser straight to the API**: the API's rate limits are per client IP, so proxying them through this server would make every buyer share one IP. Server-side calls send `X-Frontend-Token` (and `X-Client-Ip` on per-buyer calls).
- Tenant-provided text (names, descriptions, themes, about) is rendered as **text**, never as HTML.
- A store is reachable only at `<PLATFORM_DOMAIN>/<slug>` or its verified custom domain; any other host under the platform domain is an unknown store (404) with no API lookup.
- Fields added by newer APIs (for example `testMode`, `isTest`) must degrade when absent (absent = false).

## Language and UI

UI text is **pt-BR**, accessible (labels, focus, contrast AA) and works on mobile; code, identifiers and commit messages are English. Prices are formatted in BRL from integer cents.

## Security (non-negotiable)

- `FRONTEND_TRUST_TOKEN` is a server-only secret (never `NEXT_PUBLIC_`). `NEXT_PUBLIC_*` values are inlined at **build time**.
- Keep the CSP and security headers unchanged unless the PR explains it (including the `?preview=` framing exception for `DASHBOARD_ORIGINS`). Order pages are `noindex`, `no-referrer` and never cached.
- No secrets, tokens or personal data in code, tests or logs; never commit `.env*` except `.env.example`.
- Never trust spoofed forwarding headers: client IP comes only from the platform's trusted headers (see `trusted-headers.ts`).

## Tests

vitest next to the code (`src/**/*.test.ts(x)`), an in-process fake API (`src/test/fake-api.ts`) and component tests rendered on the server. New behaviour gets tests and the coverage thresholds (`vitest.config.mts`) stay. `scripts/fake-api.mjs` is a dev tool, not part of the app. `e2e/` is the Playwright browser suite against the real API from `ponteguai-api` (`pnpm e2e:backend:up`, then `pnpm e2e`, which starts `next dev`); it is excluded from `tsc`, ESLint and the Docker context, and must not run together with `pnpm dev` (same `.next/`).

## Documentation site (`src/docs`, `src/app/(docs)`, `content/`)

Public, served at the root of the **platform host only** (`/`, `/docs`, `/manual`, `/reference/public`, `/openapi/public.json`, `/sitemap.xml`); the proxy lets those paths through and a custom domain never serves them. Read `src/docs/README.md` before larger changes.

- The first path segments the docs own (`DOCS_SEGMENTS` in `src/lib/tenancy/hosts.ts`) must also be reserved store slugs here **and in the API** (`RESERVED_SLUGS`); a test keeps the `(docs)` route folders and the list in sync. A new top-level docs route means: both lists, the API, the tests.
- The docs layout is nested under the storefront root layout. Its stylesheet (`src/docs/docs.css`, class-based dark mode, `.docs-root`) is imported only by `src/app/(docs)/layout.tsx`; the store stylesheet excludes the docs sources (`@source not`). Never import docs CSS from store code or the reverse, and never put page-level rules (`body`, `html`) in the docs CSS outside `.docs-root`.
- Docs code imports through the namespaced aliases (`@/docs/lib/...`, `@/docs/components/...`, `@content/...`); `@/lib` and `@/components` are the storefront's own.
- URLs have **no trailing slash** (the app does not use `trailingSlash`); MDX links with a trailing slash still work through Next's redirect.
- **Nothing in the published site may describe something the specs do not contain.** `content/openapi/*.json` are copies of the API repository's `openapi/public.json` and `dashboard.json`: refresh with `pnpm docs:sync-specs`, never edit by hand (`pnpm docs:check-specs` fails on missing, edited or stale copies). Every `/v1/...` path in a guide must exist in a spec with that method; `<Endpoint id="..." />` fails the build for an unknown `operationId`; JSON samples carry `schema=<Name>` (or `schema=dashboard:<Name>`); titled TypeScript samples in `content/snippets` compile against the typed client. Behaviour that exists only in a README or the sources is marked **not verified**.
- Guides are English (`content/docs`); the manual is pt-BR, casual-professional, "você" (`content/manual`). UI labels quoted in the manual as `**«Label»**` must exist in the dashboard sources (`pnpm docs:check-labels`, skipped when `..\ponteguai-dashboard` is absent). New pages are added to `src/docs/lib/nav.ts`.
- **The dashboard API, the admin API, the audit log and the architecture are not published**: they are Markdown in `docs-internal/` (read on GitHub, checked by the same tests). Never add them, `/reference/dashboard` or `dashboard.json` to the public routes, sitemap or search index. No secrets, real tokens, customer data or internal hostnames in any content.
- The docs have no changelog of their own: user-visible changes go in the root `CHANGELOG.md`, which the release automation reads.

## Validation (run before saying "done")

1. `pnpm typecheck` and `pnpm lint` — zero errors.
2. `pnpm test:coverage` (includes the documentation suites: guides vs specs, samples, links, navigation, search); `pnpm build` for proxy, routing, metadata, CSP, config or documentation-route changes; `pnpm docs:check-specs` after a spec sync and `pnpm docs:check-labels` after touching the manual.
3. `pnpm e2e:typecheck` and `pnpm e2e:lint` after touching `e2e/`; run `pnpm e2e` for changes it covers (needs the backend up).

Never use `as any`, `@ts-ignore` or `eslint-disable` without a one-line reason.

## Keep docs and config in sync (same change)

| Changed | Update |
|---|---|
| Env var | `.env.example` + README + `ponteguai-infra` (`docs/env-matrix.md`, compose) |
| Route, header, cache or deployment step | README |
| API contract the storefront depends on | `src/lib/api` types + the fake API |
| API `openapi/*.json` changed | `pnpm docs:sync-specs`, then the guides the diff touches |
| Dashboard UI label quoted in the manual | `content/manual` |
| User-facing change | `CHANGELOG.md` + `package.json` version |

## Versioning

SemVer + Keep a Changelog: every user-facing change bumps `package.json` and adds a matching top entry `## [x.y.z] - YYYY-MM-DD` (`Added`/`Changed`/`Fixed`/`Removed`) in `CHANGELOG.md`; the two always agree and there is no `Unreleased` section. **`package.json` is the only source of the version**: never hard-code it or read it from an env var. **MINOR** for features, **PATCH** for fixes, **MAJOR** only for a forced behaviour change (for example a new required environment variable). List new or changed env vars explicitly.

- Before bumping, check whether the current version is already released (`git tag --sort=-creatordate`, tags are `vX.Y.Z`). **Released**: new version, new heading at the top, never add bullets to a released entry. **Not released yet**: keep the version and add bullets to its entry.
- `scripts/check-release.mjs` (CI job "Version & CHANGELOG" on PRs to `main`) enforces agreement; `release-pr.yml` opens/updates the `dev` → `main` PR when `CHANGELOG.md` changes on `dev`; merging it runs `release.yml` (tag `vX.Y.Z` + GitHub release). Deploy the API first; the storefront works with API versions N-1 and N.

## Editing rules

- Minimal, scoped changes; no drive-by refactors. Remove dead imports/code immediately.
- Comments only for non-obvious constraints, one short line.
- Conventional Commits. Commits made with an AI assistant carry `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
- Never revert user changes or run destructive git commands unless asked.

## Working as the Copilot coding agent (issues → PRs)

- Branch from `dev`; PRs target `dev` (never `main`). Title in English, imperative.
- Restate the acceptance criteria as a checklist in the PR body; finish by ticking it and listing the validation commands you ran with their results.
- If the issue is ambiguous or touches host resolution, caching, rate limiting or the CSP in a way not covered here, open the PR as draft and ask in the description.
