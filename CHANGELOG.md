# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-12-14

Needs API 0.7.0 for the review routes.

### Added

- **Order review.** The tracking page (`/s/<slug>/pedido/<token>`) has an "Avaliação" section once the order is delivered: 1 to 5 stars (accessible radio group) and an optional comment, and the buyer can change it. The new page `/s/<slug>/avaliar/<code>` (not indexed, no referrer) is where the review request link opens. The API client has `getOrderReview`, `rateOrder`, `getReviewByCode` and `rateByCode`.
- Docs: the public API guide "Order reviews", the OpenAPI specs synced from API 0.7.0, the generated client snippet and the MCP guide, and the manual page "Avaliações".

## [0.3.0] - 2026-12-14

### Added

- **Home banners in the Ponteguai storefront.** A store's home page shows its banners (API 0.6.0, `banners` on the public profile) as a carousel above the hero: scroll-snap with arrows, dots, autoplay that pauses on hover, focus, a hidden tab, the pause button and `prefers-reduced-motion`. The wide picture is used from 768 px and the phone picture below it; a banner with a title draws its text and button over the picture, a picture that carries its own text is a link named by its description, and a link without a button label makes the whole banner the link. Links are an https address (new tab) or a page of the store (prefixed with the slug in path mode). Every banner is checked on the way in: an insecure picture, a missing description or an unsafe link drops that banner, not the page. Older APIs have none.
- The manual's "Aparência" chapter explains the banners; the OpenAPI specs are synced from API 0.6.0 and the MCP guides mention the field.

## [0.2.0] - 2026-12-12

### Changed

- **The AI design studio is gone from the docs and the manual**: the page `/docs/ai-design-studio` became [Custom frontend with AI](/docs/custom-frontend/) (the prompt the dashboard gives owners, the public MCP flow, and what changes once an external frontend is published). The manual's "Aparência" chapter now covers the manual editor and the card "Quer uma loja mais personalizada?" with «Copiar prompt»; the glossary, FAQ error table, team permissions and security chapters no longer mention the studio. The security page no longer lists the reference-URL reader. The synced admin OpenAPI spec (api 0.5.0) has no `theme/suggest`, `designRunsPerMonth` or `designRuns`.

### Removed

- The e2e test of the AI design suggestions (the API no longer has the endpoint nor the fake model).

### Added

- **Subscription tabs in the manual**: the "Assinatura e cobrança" chapter describes the three tabs of «Assinatura»: «Plano» (your plan and the available plans), «Uso» (usage of the limits) and «Taxas» (accumulated fee and fee history; only shown while billing is on). Needs dashboard 0.4.0.
- **Quote loop and staff hand-off in the manual**: «Pedidos sob consulta» now describes the option «Enviar a cotação ao cliente por WhatsApp» (marked by default; what the customer receives and the three outcomes: sent, no connected channel, send failure) and «Conversas» has "Aviso e resumo quando o agente passa a conversa" (the e-mail with reason, summary and last messages, plus the WhatsApp copy to «Avisos à equipe»). Needs dashboard 0.4.0 and api 0.5.0.
- **Analytics in the manual**: a new page, [Análises - do WhatsApp ao pedido pago](/manual/analises/) (under "WhatsApp e IA", after "Conversas"), for the dashboard's «Análises» screen: the period («Últimos 7 dias», «Últimos 30 dias», «Últimos 90 dias» or «De» and «Até», at most 366 days, Brasília dates), the «Loja» filter, what each funnel number counts («Conversas», «Respondidas pelo agente», «Passaram para uma pessoa», «Pedidos avulsos», «Pedidos», «Pagos», «Receita», «Respostas do agente»), how to read the percentages (over the conversations, «Pagos» over the orders), "Sem agente", what is attributed (orders created in the conversation by the agent or by an approved quote; test, cancelled and storefront orders are left out) and why a recent period keeps growing. The glossary has "Funil (de vendas)", the nav and the manual tests list the page, and the synced dashboard OpenAPI spec (api 0.5.0) has `GET /v1/analytics/agents` and the `AgentFunnel` schema. Needs dashboard 0.4.0 and api 0.5.0.
- **Per-customer LGPD self-service in the manual**: the "Clientes" chapter has a new section "Privacidade (LGPD): exportar e excluir dados pessoais" for the dashboard card «Privacidade (LGPD)» (only Proprietário and Administrador): «Exportar dados» (a JSON file with the registration, orders, custom order requests and WhatsApp conversations), «Excluir dados pessoais» (typed exact name; orders and payments stay, anonymized, for fiscal obligations; address, notes, shipment contact, tracking link, WhatsApp conversations and custom order requests are cleared; irreversible; refused while the customer has orders in progress; third parties such as Pagar.me and WhatsApp itself are not touched) and the "Cliente removido" / «Dados removidos» states. The security chapter replaces "Ainda não há autoatendimento da LGPD" with the same description and its limits (deleting the whole company is still a request to the platform); the activity chapter lists the actions «Dados pessoais do cliente exportados» and «Dados pessoais do cliente removidos (LGPD)»; the team chapter's permissions table has the new row. Needs dashboard 0.4.0 and api 0.5.0.
- **Privacy policy and terms of use**: `/privacidade` (Política de Privacidade) and `/termos` (Termos de Uso), pt-BR LGPD-oriented templates for lawyer review, served at the platform host with the docs (indexable, in the sitemap, never on a custom domain, prerendered). The company is named "Ponteguai" and the privacy contact is `privacidade@ponteguai.com.br`, both constants in `src/lib/legal/config.ts` (no environment variables, and no CNPJ, address or court clause in the texts). `privacidade` and `termos` are reserved store slugs (storefront `RESERVED_SLUGS`/`DOCS_SEGMENTS` and the API's slug rules). Links: docs footer, store footer ("Política de Privacidade", absolute platform URL on a custom domain) and a sentence under the checkout button; the manual's security chapter points to both pages.
- **Stores with an external frontend are not served**: when the API reports `externalFrontendUrl` (the store's main address, set in the dashboard), every page of the store on the platform address (catalog, product, cart, checkout and order tracking) shows a notice with a link to that address (`/externo`, `noindex`, no cache); its `robots.txt` and sitemap answer 404 and a custom domain does not serve it. A design preview (`?preview=`) shows the notice too. Docs and the manual describe the rule (an external frontend and a custom domain are exclusive); the synced OpenAPI spec (api 0.5.0) and the typed client snippet have `externalFrontendUrl`.

## [0.1.0] - 2026-12-09

### Fixed

- The store's search box keeps the searched text: the header is rendered without the URL, so the box now reads `?q=` in the browser (`SearchInput`); without JavaScript it still works as a plain GET form.

### Changed

- **Checkout button with a payment gateway**: reads "Pagar R$ …" (the quoted total; "Pagar" until the quote is known) with "Você será direcionado ao ambiente seguro de pagamento." under it, instead of "Confirmar pedido"; stores without a gateway keep "Fazer pedido".
- **Docs, MCP**: the public MCP page documents `onlinePayments` (`get_store` and its `onlinePaymentsNote`, the typed client and `takesOnlinePayments()`, the build prompt and tips: "Fazer pedido" and "em verificação" instead of "Pagar"), brand search and filter ignoring accents; the authenticated MCP page says that a product's `imageUrls`, in order, are the photos the WhatsApp agent sends a buyer who asks for them, and that `create_product` accepts a missing SKU.
- **Manual, segurança e clientes**: deleting a whole company (an LGPD erasure request included) is done by the platform on request (the company is suspended, then deleted with all its data); erasing one customer's data inside a store is still a request to the platform. The admin API reference (`content/openapi`) is synced with api 0.4.0 (plan grants, announcements, tenant deletion, health, channels, AI usage, search).
- **Manual, agentes**: "Consultar catálogo" also sends product photos (every photo of each product, grouped, name and price on the first; up to 5 products and 20 photos per reply).
- **Manual, agentes**: a new agent starts from an instructions template (bracketed parts to fill in, a warning while some are left, «Usar modelo de instruções» when the field is empty).
- **Manual, fee base for stores without online payment**: "Assinatura" and "Loja" say that orders a store without Pagar.me arranges with the buyer count toward revenue and the platform fee once marked as paid ("Marcar como pago"), like any sale; orders still waiting or cancelled do not.
- **Manual, agentes**: "Como criar um agente" no longer lists the model and temperature fields; the dashboard stopped asking for them (the platform defaults apply).
- **Cart**: "Esvaziar carrinho" asks for confirmation in an in-page dialog (`ConfirmDialog`, built on `<dialog>`) instead of clearing at once. The docs label check also accepts JSX text that follows a closing expression brace (`{pending ? <Spinner /> : <Icon />} Salvar`), which the dashboard's new button markup uses.

### Added

- **Error monitoring with Sentry** (`@sentry/nextjs`, org `ponteguai`, project `storefront`): server, edge and browser initialisation (`instrumentation.ts`, `instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `onRequestError`), `global-error.tsx`, `error.tsx` and `s/[slug]/error.tsx` report the error, and `next.config.ts` is wrapped with `withSentryConfig` (silent, no telemetry, no tunnel route; source maps are uploaded only when `SENTRY_AUTH_TOKEN` is set, the build is unchanged without it). New variables, all optional and a no-op when the DSN is empty: `NEXT_PUBLIC_SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_ENVIRONMENT` (one value for server, edge and browser, read at build time; Docker build args), `SENTRY_TRACES_SAMPLE_RATE` (default 0) and `SENTRY_AUTH_TOKEN`. The release is the `version` of `package.json` on both sides. Privacy (LGPD): no default PII, no session replay, no user, cookies, request bodies, query strings or headers other than `user-agent`/`content-type`/`x-request-id` (the `FRONTEND_TRUST_TOKEN` never reaches Sentry), and the order token is masked in URLs, breadcrumbs, spans and transaction names (`/pedido/[token]`). Only unexpected errors are reported: Next.js redirect/not-found control flow, aborted requests and `ApiError` 4xx are ignored. The CSP `connect-src` gains the ingest origin derived from `NEXT_PUBLIC_SENTRY_DSN`.

- **Stores without a payment gateway** (API `onlinePayments` on the store profile, the checkout answer and the order page; a missing field, as from API 0.2.0, means `true`, so nothing changes until the API is deployed): the checkout button reads "Fazer pedido" instead of "Confirmar pedido", there is never a payment redirect, the buyer lands on the order page with "Pedido recebido — em verificação: a loja vai entrar em contato com você para combinar o pagamento" and the tracking link, and a `pending_payment` order shows "Em verificação" (timeline and payment card) without "Pagar agora". Stores with a gateway keep the online payment flow unchanged; test-mode notices are unchanged. Dev fake API: `FAKE_NO_GATEWAY=1`. Docs: synced public spec, a "Stores without online payment" section in the checkout-flow guide, `onlinePayments` in the typed client snippet, the samples, the order-tracking guide, the FAQ and the manual ("O que o comprador vê"). The e2e specs follow the new API (stores without a gateway show "Fazer pedido" and "Em verificação").
- **CEP autocomplete at checkout** (API `lookupPostalCode`, `GET /v1/public/postal-codes/{postalCode}`, called from the browser): once the CEP field has 8 digits the storefront looks it up (debounced, the previous request aborted, stale answers ignored) and fills street, neighborhood, city and UF, only in fields the buyer has not typed in; when the CEP changes, fields filled by the previous lookup are replaced, or cleared when the new CEP has no value for them (city-wide CEPs). Focus moves to "Número" when it is empty and the buyer is still on the CEP field. A polite live region says "Buscando CEP…", "CEP encontrado: confira o endereço." or "CEP não encontrado: preencha o endereço." (404); 503, 429 and network errors are silent and the form stays manual. New `lookupPostalCode` in `src/lib/api` and in the dev fake API (`85851000`, city-wide `85850000`, `99999999` = unavailable). Docs: synced public spec, a "Prefill the address from the CEP" step in the checkout-flow guide and `lookupPostalCode()` / `PostalCodeAddress` in the typed client snippet.
- **Documentation: product brand and tags.** The synced public and dashboard OpenAPI specs include `Product.brand`/`tags`, the `brand`/`tag` filters and the new `listFacets` (`GET /v1/public/stores/{slug}/facets`) and `GET /v1/products/facets` operations. The typed client snippet gains `Product.brand`/`tags`, `listProducts({ brand, tags })` and `getFacets()`; the checkout-flow guide has a "Brands and tags" section; the getting-started sample and both MCP tool tables (`list_catalog_facets` on the authenticated server, `list_facets` on the public one) are updated. The store pages ignore the new fields for now.
- **Release automation**: `release-pr.yml` opens/updates the `dev` → `main` release PR from the top `CHANGELOG.md` entry, `release.yml` tags `vX.Y.Z` and publishes the GitHub release when `package.json` changes on `main`, and `scripts/check-release.mjs` (also the CI job "Version & CHANGELOG" on PRs to `main`) fails when `package.json`, the top changelog entry and the release tags disagree. `.github/copilot-instructions.md` documents the conventions.
- **Public documentation site** (merged from the former `ponteguai-docs` repository): served by this app at the root of the platform host: the landing page `/`, the developer guides `/docs/**` (public API, MCP, storefront building, security), the pt-BR store-owner manual `/manual/**`, the public API reference `/reference/public`, `/openapi/public.json`, the search index and `/sitemap.xml`. Code in `src/docs`, routes in `src/app/(docs)` (nested under the storefront root layout, with its own stylesheet and class-based dark mode), content in `content/`. The proxy lets these paths through on the platform host only (on a custom domain `/` and `/docs` belong to the store), `docs`, `manual`, `reference` and `openapi` are reserved store slugs (also in the API), the platform `robots.txt` lists the docs sitemap, and the bare platform root is the docs landing page instead of a 404. Scripts `pnpm docs:sync-specs`, `pnpm docs:check-specs` and `pnpm docs:check-labels`; new build-time variables `NEXT_PUBLIC_MCP_BASE_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SECURITY_CONTACT_URL` (Docker build args). The four formerly internal pages (dashboard API, admin API, audit log, architecture) are no longer published: they are Markdown in `docs-internal/`, read on GitHub. The documentation has its own Open Graph / Twitter card (`src/docs/assets/og-docs.png`, generated by `ponteguai-brand`). See `src/docs/README.md`.
- **End-to-end browser suite in `e2e/`** (Playwright, Chromium): catalog, cart, checkout, order tracking, themes and `?preview=`, tenancy by path / host / custom domain, suspended stores, mobile, accessibility, uploads and store test mode, against the real API from `ponteguai-api` (`pnpm e2e:backend:up`, `pnpm e2e`, which starts `next dev`); CI job `e2e`. Replaces the storefront specs of the standalone `ponteguai-e2e` repository.
- **Store test mode** (API `testMode` on the store profile, `isTest` on the checkout answer and the order page; absent = false for
  older APIs): a non-dismissible, theme-independent "Loja em modo de teste" banner on every store page, a "Este é um pedido de teste"
  line above the checkout button, and a prominent "Pedido de teste" banner on the order page (also once the store is live again).
  Stores in test mode are `noindex, nofollow`, with an empty sitemap and no `Sitemap:` line in `robots.txt`; canonicals are unchanged.
  Fake API: `FAKE_TEST_MODE`, `POST /__testmode?on=1|0`, `FAKE_OMIT_TEST_FIELDS`.
- **Vercel as the primary deployment target**: `vercel.json` (Next.js, functions in São Paulo `gru1`), a "Deploying on Vercel"
  section (project settings, env vars, platform apex + `www` domains, tenants' domains attached by the API, Pro plan,
  image-optimization cost trade-off) and a short "Self-hosting (Docker)" fallback. `output: "standalone"` is now skipped when
  `VERCEL` is set.
- **Trusted frontend headers**: with the server-only `FRONTEND_TRUST_TOKEN`, every server-side API call (proxy `resolve`, cached
  catalog reads, sitemap) sends `X-Frontend-Token` alone (the API's shared bucket, `FRONTEND_RATE_LIMIT_PER_MINUTE`); per-buyer
  dynamic calls (catalog search, design preview) add `X-Client-Ip` so the API rate-limits by the buyer's IP. The token is a
  constant, so the data cache is still shared across buyers (verified). The address comes from
  `x-vercel-forwarded-for` / `x-forwarded-for` on Vercel, or from `x-forwarded-for` with `TRUST_FORWARDED_FOR=true` when
  self-hosting; it must be a single valid IPv4/IPv6 address. Nothing is sent without the token; the browser never sends either header
  (order tracking, quote and checkout are browser calls).
- `FRONTEND_TRUST_TOKEN`, `TRUST_FORWARDED_FOR` in `.env.example`; `.vercel` is git/docker ignored.
- Order tracking page: per-shipment "Rastrear na transportadora" link (`trackingUrl`, https only, `rel="noopener noreferrer"`),
  an accessible vertical timeline of shipment events (`events`, newest first), and a refund banner (`refund`: pending,
  partial, full, with amounts and net paid). Payment status copy for `partially_refunded` and `refunded`, and for
  cancelled shipments. Older API versions without these fields keep working.
- Test that a suspended store (API 404) is indistinguishable from an unknown store.
- Fake API: tracking link and events on shipments, `POST /__refund?mode=pending|partial|full|none`.

- Catalog result count ("N produtos") and numbered pagination with total pages, driven by the API's `X-Total-Count`
  header, with a graceful fallback to previous/next when the header is missing; out-of-range pages get a way back.
- `rel=prev/next`, self-canonical pages and `noindex` for search results and out-of-range pages.
- Documentation for serving product images from the platform's Supabase storage host (`IMAGE_OPTIMIZE_HOSTS`).
- `FAKE_NO_TOTAL` in the fake API; it now emits `X-Total-Count` and exposes it through CORS.

- Production-readiness tooling: coverage (`pnpm test:coverage`, thresholds enforced in CI), GitHub Actions CI
  (typecheck, lint, tests with coverage, build, Docker image), CodeQL, Dependabot and a pull request template.
- Multi-stage `Dockerfile` (Next.js `output: "standalone"`, non-root user, health check) and `.dockerignore`.
- `GET /api/health` liveness probe that bypasses the host-resolving proxy and never calls the platform API.
- Security policy (`SECURITY.md`) and this changelog.
- Tests for the security headers, the `?preview=` framing exception, the proxy and the health route.

### Changed

- `docs-internal/dashboard-api.md` and the synced dashboard OpenAPI spec (`content/openapi/dashboard.json`) describe the new plan limits (WhatsApp numbers, AI agents, monthly AI replies and design runs; API migration 0026).
- Host resolution cache for serverless: found stores are reused for 30 s (was 60 s) and unknown hosts/slugs for 10 s (was 60 s,
  so a tenant who just activated a domain goes live quickly). The cache is documented as a per-instance, best-effort layer;
  the lookup also asks for Next's data cache (`revalidate: 30`, tags `host:<host>` / `slug:<slug>`), which was verified to have
  no effect inside `proxy.ts`. The shared layer is the API's CDN cache (`s-maxage`).
- Catalog search (`?q=`) is no longer cached by Next (`no-store`) and is rate limited per buyer.
- `listProducts` of the server-side API client returns `{ items, total }` (was a bare array); the page limit of the
  catalog is now 5000 pages (was 500).
- SVG images are never sent through the image optimizer (they render as-is).
- Security headers are built by `src/lib/security/headers.ts` (same policy, plus `X-Permitted-Cross-Domain-Policies`
  and `usb=()` in `Permissions-Policy`).
- `package.json`: `license: UNLICENSED`, `engines.node >= 22` and `packageManager` (pnpm 12.5.1).
- `/healthz` was replaced by `/api/health`.

### Fixed

- The home page had no `<title>`: the catalog's metadata no longer overrides the layout with `undefined` (the store
  name is the title, with a description).
- Focus was lost after a server-side checkout address error (`focus()` ran while the fieldset was still disabled): it
  now moves after the form is enabled again, also for client-side errors and the error summary.
- The design-preview banner (and the overlay product cards) used Tailwind's `text-white`, which turns dark on dark
  themes; they now use literal colors.

### Removed

- Platform subdomain stores (`<slug>.<PLATFORM_DOMAIN>`, and `<slug>.localhost` in development). A store is reachable
  only at `https://<PLATFORM_DOMAIN>/<slug>` or on its own verified custom domain. Any other host under the platform
  domain is treated as an unknown host (404, no API lookup); no wildcard DNS/TLS is needed. The `subdomain` store mode
  is gone (`DEV_STORE_SLUG` pinning now behaves like a custom domain: no slug in URLs).

### Initial import

- Multi-tenant storefront: host-based store resolution (platform path mode, subdomains, custom domains), catalog,
  product pages, cart, checkout with delivery address, order tracking, SEO (metadata, JSON-LD, robots, sitemap).
- Store themes rendered from the API (palette, fonts, radius, density, layout variants, home sections) and the
  `?preview=<token>` design preview for the dashboard.
- Security headers, browser-direct API calls for buyer actions, unit tests and a fake API for development.
