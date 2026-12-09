# Ponteguai developer documentation

The public documentation site of the Ponteguai platform, merged into the storefront app: guides for third-party storefront developers, the **MCP guides** (the public read-only server for building storefronts, and the authenticated server inside the API with which AI clients such as Claude, Cursor or VS Code manage a company, with OAuth through Clerk), the interactive public API reference and a
**user manual for store owners and their teams ("Manual do lojista")** in Brazilian Portuguese. The developer docs are in English.

- **Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS 4, MDX (`@mdx-js/mdx`, evaluated on the server), Shiki, Scalar API Reference, Mermaid (client side), MiniSearch (client side).
- **Audiences:** (a) agencies and third parties building a storefront against the public API, (b) tenants' developers and AI agents using the MCP server, (c) store owners and their staff (the manual).
- **Public site only.** The pages for the platform team (dashboard API, admin API and back-office, audit log, architecture) are **not published**: they are plain Markdown in `docs-internal/` (see [Internal pages](#internal-pages-docs-internal)). There is no dashboard API reference page and no dashboard spec is served.

## Where it is served

By the storefront app, at the **root of the platform host** (`PLATFORM_DOMAIN`): `/` (landing), `/docs/**`, `/manual/**`, `/reference/public`, `/openapi/public.json`, `/search-index.json`, `/sitemap.xml` and `/icon.svg`.

- The routes live in the route group `src/app/(docs)/` (the group adds no URL segment). The storefront's root layout (`src/app/layout.tsx`, `<html lang="pt-BR">`, Tailwind globals) wraps everything; `src/app/(docs)/layout.tsx` is nested in it and adds the header, footer and theme.
- The proxy (`src/proxy.ts`, `src/lib/tenancy/routing.ts`) lets those paths through **on the platform host only**, without a store lookup. On a store's own domain `/` is the store.
- The first path segments are **reserved slugs**: `docs manual reference openapi` (plus the dotted files `search-index.json`, `sitemap.xml`, `icon.svg`, which can never be a slug). They are exported as `DOCS_SEGMENTS` from `src/lib/tenancy/hosts.ts` and must stay in sync with the API's `RESERVED_SLUGS`, so no store can be named like a documentation page.
  `src/docs/tests/integration.test.ts` fails when a top-level route of `(docs)` is missing from `DOCS_SEGMENTS` (or the other way round) or when a directory-style segment is not in `RESERVED_SLUGS`.
- The storefront is a server app, not a static export: `next build` prerenders the pages that have `generateStaticParams` with `dynamicParams = false` (guides, manual pages, `/reference/public`, the OpenAPI copy, the search index, the sitemap).
- URLs have **no trailing slash** (the storefront does not use `trailingSlash`): `docHref`, `manualHref`, the sitemap, the search index and the canonical metadata produce `/docs/x`. The MDX content still has many links written as `/docs/x/`; Next redirects them, and the link tests treat `/x/` and `/x` as the same page.

## Layout

| What | Where |
| --- | --- |
| Code (content loading, MDX pipeline, navigation, search, spec helpers, site config) | `src/docs/lib/*.ts` |
| React components (header, sidebar, search dialog, MDX components, Scalar, Mermaid...) | `src/docs/components/*` |
| Styles of the docs | `src/docs/docs.css` |
| Routes | `src/app/(docs)/`: `layout.tsx`, `page.tsx`, `not-found.tsx`, `sitemap.ts`, `icon.svg`, `docs/`, `manual/`, `reference/[api]/`, `openapi/[file]/route.ts`, `search-index.json/route.ts` |
| Guides (English MDX) | `content/docs/**` |
| Manual do lojista (pt-BR MDX) | `content/manual/**` |
| OpenAPI copies and manifest | `content/openapi/` |
| Real, tested TypeScript files embedded in the guides | `content/snippets/` |
| Pages for the team, not published | `docs-internal/*.md` |
| Scripts | `scripts/docs/{sync-specs,check-specs,check-labels}.mjs` and `scripts/docs/lib/` |
| Tests | `src/docs/tests/*.test.ts` (shared helpers in `helpers.ts`) |

The storefront has its own `@/lib/*` and `@/components/*`, so every docs import is namespaced: `@/docs/lib/x`, `@/docs/components/x`. Docs files import each other with relative paths (`./`, `../lib/`). `@content/*` points at `content/*`.
The content is read with `fs` relative to the **repository root** (`process.cwd()`: the Next server and Vitest both run there).

## Scripts

| Script | Purpose |
| --- | --- |
| `pnpm docs:sync-specs` | Copies `openapi/public.json` and `openapi/dashboard.json` from the API repository into `content/openapi/` and writes `manifest.json` (hashes). |
| `pnpm docs:check-specs` | Checks the copies (see below). |
| `pnpm docs:check-labels` | Checks that every UI label quoted in the manual as `**«Label»**` exists in the dashboard sources (`..\ponteguai-dashboard`, or `DASHBOARD_REPO_PATH`). Skipped with a clear message when that repository is absent (CI). See "Manual do lojista". |
| `pnpm test` / `pnpm exec vitest run src/docs` | The whole suite / only the docs tests (they compile every MDX page: slow, the config gives them 60 s each). |
| `pnpm typecheck` / `pnpm lint` | The storefront's own commands; they cover the docs too. |

## OpenAPI specs: sync and staleness

The API repository owns `openapi/public.json` and `openapi/dashboard.json` (generated by its `pnpm openapi:export`). This app consumes **copies** in `content/openapi/`, committed together with a `manifest.json` of SHA-256 hashes.
Both copies are loaded: the guides legitimately mention dashboard endpoints (for example `GET /v1/audit-logs` in the authenticated MCP guide) and the tests check every `/v1/...` path against both specs; samples tagged `schema=dashboard:Name` validate against `dashboard.json`. **Only `public.json` is served and shown** (`/openapi/public.json`, `/reference/public`, the search index).

```powershell
pnpm docs:sync-specs                              # from ..\ponteguai-api (a sibling of this repository)
$env:API_REPO_PATH = "D:\work\ponteguai-api"      # or from somewhere else
pnpm docs:sync-specs
```

`pnpm docs:sync-specs` exits 1 with the path it looked for and how to fix it when a source file is missing, and refuses to copy a spec that is not OpenAPI 3.1 or has operations without an `operationId`.

`pnpm docs:check-specs` fails with an actionable message when:

- a copy or the manifest is **missing**, or a copy is not valid;
- a copy was **edited by hand** (its hash differs from the manifest);
- a copy is **stale**: the API repository is reachable (`API_REPO_PATH` or `..\ponteguai-api`) and its file differs from the copy.

When the API repository is not reachable (CI, Docker) only the integrity of the copies is checked and a warning is printed; set `SPECS_REQUIRE_SOURCE=1` to make that an error. The storefront's `build` does not run this check: run it yourself before a release.

Refresh flow: the API changes its contract, `pnpm docs:sync-specs` here, review the diff, adjust the guides if tests fail (they check the guides against the specs), commit.

## Content

Guides are MDX files in `content/docs/**` with frontmatter (`title`, `description`). The sidebar order is explicit in `src/docs/lib/nav.ts`; a test fails when a page is missing there.

MDX helpers:

- `<Endpoint id="checkout" />` prints method, path and summary from the spec and **fails the render** if the `operationId` does not exist (`api="dashboard"` for the other spec; those operations are shown without a link, because the dashboard reference is not published).
- `<Callout type="note | tip | warning | danger" title="...">`.
- `<CodeFile file="storefront-client.ts" />` embeds a file of `content/snippets/` (real, type-checked TypeScript; tested against the contract).
- ```` ```ts title="file.ts" ```` shows a file name; ```` ```mermaid ```` renders a diagram in the browser (the source stays in the HTML); ```` ```json schema=CheckoutRequest ```` marks a JSON sample that tests validate against that schema of `public.json` (`schema=Product[]` for arrays, `schema=dashboard:Name` for `dashboard.json`).

Published pages must not link to `/docs/internal` or `/reference/dashboard`: a test fails if they do.

### Internal pages (`docs-internal/`)

The four pages that used to be marked `internal: true` (dashboard API, admin API and back-office, audit log, architecture) are plain Markdown in `docs-internal/`, kept only in the repository and **not published**: there is no `internal` frontmatter, badge or sidebar group any more. They still must not drift from the contract (see below).

### How accuracy is enforced

`pnpm exec vitest run src/docs` checks, among other things:

- **Sync script behavior:** copy, manifest, missing/invalid/stale/hand-edited copies, the CLI exit code.
- **Reference completeness:** the server-rendered operation list contains every `operationId`, method and path of the specs.
- **No invented endpoints:** every `/v1/...` path (and `METHOD /path`) written in any guide, in prose or in code, exists in `public.json` or `dashboard.json` with that method; `<Endpoint>` ids exist.
- **Samples:** JSON samples tagged with `schema=` validate against the OpenAPI schemas (Ajv, JSON Schema 2020-12); titled TypeScript files in the guides compile against the typed client; the typed client is exercised with a fake `fetch` and
  every call must be a real operation with declared query parameters and headers and schema-valid bodies; its interfaces have the same property names as the spec schemas.
- **Navigation and links:** every page is in the sidebar, every internal link and anchor resolves (with or without a trailing slash), every page compiles as MDX, the search index points at existing anchors, has no trailing slashes and finds guides and operations.
- **`docs-internal/`:** every `/v1/...` path and `METHOD /v1/...` written in `docs-internal/*.md` exists in a spec with that method; `schema=Name` / `schema=dashboard:Name` JSON samples validate; relative links (`./x.md#anchor`, `../content/...`) point to existing files and headings; no published page links to `/docs/internal` or `/reference/dashboard`.
- **Callouts:** every `<Callout type>` is one the component renders.
- **Integration:** every top-level route of `src/app/(docs)` is in `DOCS_SEGMENTS` and reserved, so a new docs route cannot silently collide with store slugs.
- **Store test mode:** the profile (`testMode`) and the checkout and order samples (`isTest`) are validated against the specs because those fields are required there; the typed client carries them. The behavior around them (what test mode excludes, `[TESTE]` e-mails, the 60 s profile cache, the migration 0024 backfill) is written from the API README and is not verifiable by these tests.

Behavior described in the READMEs but not in the specs (CORS origins, rate limits, e-mails, MCP) is written from the sources named in the page and cannot be verified by these tests. The one exception is the **tool catalogue of the authenticated MCP guide** (`/docs/mcp/authenticated`): a test compares its 27 tool names, permissions and hints with the table in the API repository's README (skipped when that repository is absent), and checks that the guide's `getAiAccess`/`setAiAccess` operations and the audit actor type `mcp` exist in the synced spec. The real OAuth consent flow of AI clients and Clerk's token format are not verifiable here.

## Manual do lojista (store owner's manual, pt-BR)

A first-class section at `/manual` for **store owners and their teams** (non-developers), written in Brazilian Portuguese. It has its own sidebar, appears in the top navigation and in the search (group "Manual do lojista"), and its pages are wrapped in `lang="pt-BR"`; the developer docs stay in English.

- **Where:** `content/manual/*.mdx` (flat, one page per topic); order and sections in `MANUAL_NAV` (`src/docs/lib/nav.ts`); routes in `src/app/(docs)/manual/`. Pages use the same MDX pipeline and components (`<Callout>` and code blocks get Portuguese labels in the manual).
- **Source of truth:** the real product: the dashboard's routes, screens, form labels, button texts and error messages (`..\ponteguai-dashboard\src`), plus the READMEs of the API, dashboard and storefront and `ponteguai-infra\docs\sandbox-validation.md`. Anything not implemented says so plainly (for example: tracking is typed by hand, no carrier integration, no stock control, no LGPD self-service, no support contact address in the product).
- **Label convention:** a label shown by the dashboard (button, field, tab, menu item, dialog title) is written as **`**«Label»**`** (bold between guillemets), exactly as the UI shows it. Other bold text is free. `pnpm docs:check-labels` verifies that each marked label appears **literally** in the dashboard sources, as a whole text (delimited by quotes, a template string or JSX tags, so "Salvar" does not match inside "Salvar alterações").
  Sibling repositories are read-only and not available in CI, so the check is **skipped** with a clear message when `..\ponteguai-dashboard` (or `DASHBOARD_REPO_PATH`) is absent; `LABELS_REQUIRE_SOURCE=1` makes that an error. The extraction logic has unit tests (`src/docs/tests/labels.test.ts`), and `src/docs/tests/manual.test.ts` runs the same check when the dashboard is present.
- **Tests** (`src/docs/tests/manual.test.ts`): every page compiles as MDX; the sidebar lists exactly the existing pages; required topics exist; the text is Portuguese; every internal link and anchor (to the manual and to the developer docs) resolves and no page is orphaned; labels follow the convention; the search index contains the manual and is accent-insensitive.
- **Screenshots:** none exist yet (the dashboard needs a Clerk login). The manual describes where to click in text, and there is deliberately no placeholder component.

## Search

Client-side, offline, no service: the app serves `/search-index.json` (guide sections, manual sections and every operation of the public API, prerendered at build time) and the browser searches it with MiniSearch (`Ctrl K` or the Search button). Search ignores accents, so `configuracao` finds "configuração".

## API reference

`/reference/public` shows a server-rendered table of every operation (works without JavaScript, deep links `#op-<operationId>`) and the interactive Scalar reference below it, loaded lazily in the browser from `/openapi/public.json`. Scalar runs without telemetry, agent, MCP promotion, developer tools or web fonts from a CDN, so nothing is requested from another origin;
"Try it" requests go to the API base URL and are subject to the API's CORS rules (the storefront's CSP allows its own origin and the API origin).

## Configuration

All optional. The `NEXT_PUBLIC_*` values are inlined at **build time**.

| Variable | Default | Used for |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL`, then `NEXT_PUBLIC_API_URL` | `https://api.example.com` | Server URL of the interactive reference and the base URL in the examples. `NEXT_PUBLIC_API_URL` is the storefront's own variable and is the fallback |
| `NEXT_PUBLIC_MCP_BASE_URL` | `https://mcp.example.com` | MCP examples |
| `NEXT_PUBLIC_SITE_URL` | `https://${PLATFORM_DOMAIN}` when set, else `http://localhost:3002` | Canonical URLs, sitemap, robots |
| `NEXT_PUBLIC_SECURITY_CONTACT_URL` | empty | Reporting channel shown on the Security page |

`siteUrl` is **baked into the static pages at build time** (metadata, sitemap, `robots.txt`): build with the right `NEXT_PUBLIC_SITE_URL` or `PLATFORM_DOMAIN`; changing them at runtime does not update pages that were already prerendered.

## Known limitations

- The interactive "Try it" requests are subject to the API's CORS rules and will usually be blocked from the platform origin.
- Mermaid, Scalar and the search dialog run in the browser; the Mermaid diagram source is shown until they load (or if JavaScript is disabled).
