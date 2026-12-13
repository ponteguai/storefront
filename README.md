# Ponteguai: storefront

Public storefront (Next.js 16, App Router) of a multi-tenant SaaS: **one deployment serves many stores**. Buyers are
anonymous; every store has its own catalog, branding and checkout, backed by the platform's public API
(`/v1/public`). All UI text is Brazilian Portuguese; there is no i18n layer. The same app also serves the platform's **public
documentation site** at the root of the platform host (see [Documentation site](#documentation-site)).

## Quick start

```powershell
pnpm install
Copy-Item .env.example .env.local      # then edit
pnpm dev                               # http://localhost:3002
```

Without the real API you can use the bundled fake (30 products, a former slug, a custom-domain host):

```powershell
node scripts/fake-api.mjs              # http://localhost:3001
```

Development URLs (no `PLATFORM_DOMAIN`):

| URL | Store |
| --- | --- |
| `http://localhost:3002/demo/...` | path mode, slug `demo` |
| `http://localhost:3002/` (no `DEV_STORE_SLUG`), `/docs`, `/manual` | the documentation site |
| `http://localhost:3002/` with `DEV_STORE_SLUG=demo` | that store owns the host (no slug in URLs; the documentation is not served) |
| any real hostname pointing to 127.0.0.1 (hosts file) | custom-domain mode (`resolve?host=`) |

Scripts: `dev` (port 3002), `build`, `start`, `lint`, `typecheck`, `test`, `test:watch`, `test:coverage`, `docs:sync-specs`,
`docs:check-specs`, `docs:check-labels`, and the end-to-end ones (`e2e*`).

## Routes (as the buyer sees them)

| Route | What |
| --- | --- |
| `/` | catalog: grid, search `?q=`, result count ("N produtos"), numbered pagination `?pagina=` |
| `/produto/[id]` | product page, JSON-LD `Product`/`Offer` (BRL) |
| `/carrinho` | cart (client, server-priced via `quote`) |
| `/checkout` | buyer form + summary; creates the order |
| `/pedido/[token]` | order tracking (private, `noindex`, `no-referrer`, never cached) |
| `/pedido` | the last order placed in this browser for this store |
| `/robots.txt`, `/sitemap.xml` | per store, host-aware (canonical domain when the store has one) |
| `/api/health` | liveness probe (any `Host`, never calls the API, bypasses the proxy) |

In path mode every URL gets the `/{slug}` prefix (`/acme/carrinho`). Internally everything is the single route tree
`src/app/s/[slug]/...`; `/s/` URLs are never produced and never reachable from outside.

## Documentation site

The platform's public documentation lives in this repository (it used to be the separate `ponteguai-docs`): developer guides for
storefront builders and AI assistants, the pt-BR **Manual do lojista** for store owners and the public API reference.
It is served at the **root of the platform host** (`https://<PLATFORM_DOMAIN>/`, `/docs`, `/manual`, `/reference/public`,
`/openapi/public.json`, `/search-index.json`, `/sitemap.xml`) and the legal pages `/privacidade` and `/termos`; a custom domain never serves it (there `/` and `/docs` belong to the store).

| Where | What |
| --- | --- |
| `src/app/(docs)/` | the routes (a route group nested under the storefront's root layout: own header/footer, own stylesheet `src/docs/docs.css`, class-based dark mode) |
| `src/docs/` | the engine (`lib`: content loading, MDX, search, specs, nav; `components`), its tests (`tests`) and its README |
| `content/` | `docs/` (English guides), `manual/` (pt-BR manual), `openapi/` (copies of the API specs, never edited by hand), `snippets/` |
| `docs-internal/` | Markdown for the team (dashboard API, admin API, audit log, architecture): **not published**, read on GitHub |
| `scripts/docs/` | `pnpm docs:sync-specs` (copy `openapi/*.json` from `..\ponteguai-api`), `docs:check-specs`, `docs:check-labels` |

The pages are prerendered at build time. The reserved first segments (`docs`, `manual`, `reference`, `openapi`, `privacidade`, `termos`) are
also reserved store slugs, here (`src/lib/tenancy/hosts.ts`, `DOCS_SEGMENTS`) and in the API; a test keeps the route folders and
the list in sync. Build-time variables: `NEXT_PUBLIC_MCP_BASE_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SECURITY_CONTACT_URL`
(and `NEXT_PUBLIC_API_URL`, shared with the storefront). How accuracy is enforced (guides vs specs, samples, links, labels) is in
[src/docs/README.md](src/docs/README.md).

### Privacy policy and terms of use

`/privacidade` (Política de Privacidade) and `/termos` (Termos de Uso) are pt-BR pages of the same documentation site: LGPD-oriented
templates **meant to be reviewed by a lawyer** before launch (`src/docs/legal/`; bump `LEGAL_LAST_UPDATED` in `src/lib/legal/config.ts`
with every edit of the texts). They are in the sitemap, indexable, and, like the docs, only served on the platform host: a custom domain
never serves them (the path belongs to the store). The company identity is not hard-coded: `LEGAL_COMPANY_NAME`, `LEGAL_COMPANY_CNPJ`,
`LEGAL_COMPANY_ADDRESS`, `LEGAL_PRIVACY_EMAIL` and `LEGAL_JURISDICTION` (see Environment) are read **at request time**, which is why the two
pages are rendered on demand instead of prerendered. Store pages link to the platform policy (footer, and under the checkout button): relative
in path mode, `https://<PLATFORM_DOMAIN>/privacidade` on a custom domain.

## Environment

| Variable | Scope | Meaning |
| --- | --- | --- |
| `API_URL` | server (runtime) | API base URL for SSR and the proxy; may be an internal address. Default `http://localhost:3001`. |
| `NEXT_PUBLIC_API_URL` | **build time** | Public URL of the same API, called from the buyer's browser. Also feeds the CSP `connect-src`. |
| `PLATFORM_DOMAIN` | server (runtime) | e.g. `loja.example.com`. **Must equal the API's `PLATFORM_DOMAIN`.** Empty in development. |
| `DEV_STORE_SLUG` | server (runtime) | Development only: pins one store to localhost / IP hosts. |
| `IMAGE_OPTIMIZE_HOSTS` | build time | Optional comma-separated image hostnames served through `next/image` optimization. |
| `DASHBOARD_ORIGINS` | server (runtime) | Optional comma-separated origins (`https://painel.example.com`) allowed to embed **design previews** in an iframe. |
| `LEGAL_COMPANY_NAME` | server (runtime) | Company that operates the platform, named in the privacy policy and the terms (`/privacidade`, `/termos`). Default `Ponteguai`. |
| `LEGAL_COMPANY_CNPJ`, `LEGAL_COMPANY_ADDRESS` | server (runtime) | Optional. Shown next to the company name only when set. |
| `LEGAL_PRIVACY_EMAIL` | server (runtime) | Privacy contact (Encarregado) and contact of the terms, shown as a `mailto:` link. Unset or not an e-mail address: the pages say the contact is the one indicated in the dashboard and on the site. **Set it before going live.** |
| `LEGAL_JURISDICTION` | server (runtime) | Court clause of the terms ("Fica eleito o ..."). Default `foro da comarca da sede da empresa`. |
| `FRONTEND_TRUST_TOKEN` | server (runtime), **secret** | Same value as the API's `FRONTEND_TRUST_TOKEN`. Sent as `X-Frontend-Token` on every server-side API call (generous shared bucket), plus `X-Client-Ip` on per-buyer dynamic calls, see "Trusted frontend headers". Never `NEXT_PUBLIC_`. |
| `TRUST_FORWARDED_FOR` | server (runtime) | Self-hosting only: `true` when a proxy in front **overwrites** `X-Forwarded-For`. Ignored on Vercel. |
| `VERCEL` | set by the platform | Presence means "running on Vercel": trusts Vercel's client-IP headers and skips `output: "standalone"`. Do not set it yourself. |
| `PORT`, `HOSTNAME` | server (runtime), Docker only | Standard Next.js standalone server settings; the Docker image sets `3000` and `0.0.0.0`. Meaningless on Vercel. |
| `NODE_ENV` | runtime/build | Set by Next (`production` in the image); development relaxes the CSP for HMR. |
| `NEXT_PUBLIC_SENTRY_DSN` | server, edge and browser, **build time** | Optional. One DSN for all three (inlined). **Empty = error monitoring is a no-op** (dev, tests, CI, e2e), see "Error monitoring". Its host is added to the CSP `connect-src`. Docker: `--build-arg`. |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | server, edge and browser, **build time** | Environment tag of the events. Default `NODE_ENV`. |
| `SENTRY_TRACES_SAMPLE_RATE` | server + edge (runtime) | Share of server requests traced, 0-1. Default `0` (off). The browser never traces. |
| `SENTRY_AUTH_TOKEN` | build time, **secret** | Optional. Uploads source maps to Sentry (org `ponteguai`, project `storefront`) and removes them from the build output. Unset = no upload, the build works the same. Never `NEXT_PUBLIC_`. |
| `FAKE_API_PORT`, `FAKE_THEME`, `FAKE_NO_TOTAL`, `FAKE_TEST_MODE`, `FAKE_OMIT_TEST_FIELDS`, `FAKE_NO_GATEWAY` | dev tool only | Used by `scripts/fake-api.mjs` (port, saved theme `night`/`linen`, `FAKE_NO_TOTAL=1` to omit `X-Total-Count`, `FAKE_TEST_MODE=1` to start in store test mode, `FAKE_OMIT_TEST_FIELDS=1` to emulate an older API without `testMode`/`isTest`/`onlinePayments`, `FAKE_NO_GATEWAY=1` for a store without a payment gateway). Not read by the app. |

`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` and `IMAGE_OPTIMIZE_HOSTS` are inlined at **build time**: in Docker they are `--build-arg`s, and the
image only works against the API origin it was built for. `NEXT_PUBLIC_API_URL` (and `NEXT_PUBLIC_SENTRY_DSN`, if used) must also be set for `pnpm start`
(the CSP header is computed from them). Every variable is listed in `.env.example`.

### Error monitoring (Sentry)

`@sentry/nextjs` reports **unexpected** errors only: server (`sentry.server.config.ts`, `onRequestError` in
`src/instrumentation.ts`), edge (`sentry.edge.config.ts`) and browser (`src/instrumentation-client.ts`, plus
`global-error.tsx`, `error.tsx` and `s/[slug]/error.tsx`). With an empty DSN nothing is initialised. The release is the
`version` of `package.json` on both sides. There is no tunnel route: the browser talks to Sentry directly, so its ingest
host (derived from `NEXT_PUBLIC_SENTRY_DSN`, never hard-coded) is allowed in the CSP `connect-src`.

- **Not reported** (`src/lib/observability/report-filter.ts`): Next.js `redirect()`/`notFound()` control flow, aborted
  requests, `ApiError` 4xx, and (browser only) requests that got no answer.
- **Privacy / LGPD** (`src/lib/observability/scrub.ts`, applied to events, transactions, spans and breadcrumbs):
  `sendDefaultPii: false`, no session replay, no user; cookies, request bodies, query strings and every header except
  `user-agent`, `content-type` and `x-request-id` are dropped (so `X-Frontend-Token`, whose value is also blanked
  wherever it appears, never leaves the server); the order token is masked in URLs, breadcrumbs, spans and transaction
  names (`/pedido/[token]`); e-mails, bearer values and long opaque ids are masked; console breadcrumbs are dropped.
- Release/source maps: the build uploads them only when `SENTRY_AUTH_TOKEN` is set (CI and local builds do not).

## Host resolution (`src/proxy.ts`)

`proxy.ts` (Next 16's middleware) classifies the `Host` header (`lib/tenancy/hosts.ts`), asks the API when needed
(`lib/tenancy/routing.ts`), and rewrites to `/s/<slug>/...` with an `x-storefront-mode` request header that the route
tree trusts (the proxy always overwrites it; a request that did not pass through the proxy has no mode and is a 404).

A store is reachable **only** at `https://<PLATFORM_DOMAIN>/<slug>` (path mode) or on its own verified custom domain.
There are no `<slug>.<PLATFORM_DOMAIN>` stores and no wildcard DNS for the platform domain.

| Host | Mode | Slug comes from | Lookup |
| --- | --- | --- | --- |
| `PLATFORM_DOMAIN` or `www.` | `path` | first path segment | `resolve?slug=&host=<platform>` |
| any other host under `.PLATFORM_DOMAIN` | unknown host: 404 like an unknown store | none | **none** (short-circuit) |
| anything else public | `custom_domain` | the API (`resolve?host=`) | `resolve?host=` |
| localhost/IP, no platform domain | `path`, or pinned by `DEV_STORE_SLUG` | path / env | `resolve?slug=` |

- The bare platform host `/` has no store: a plain "Loja não encontrada" page (404). Reserved slugs (`admin`, `api`,
  `www`, `_next`, ...), platform subdomains, IPs, `localhost`, single labels and non-public suffixes (`.local`, `.test`,
  ...) never reach the API.
- **Redirects (308):** a former slug goes to the current one (`/old/x` → `/new/x`); on the platform host a store with
  an active custom domain is redirected to `https://<customDomain>/...` (a former slug goes straight there, one hop).
  No canonical redirect in development.
- Unknown or suspended stores → 404 (`not-found`). If the API cannot answer for a **custom domain** (down, 429) the
  visitor gets a small 503 with `Retry-After` instead of a guess; for path mode the page is served and its own
  fetches handle the failure.
- Lookups are cached in memory per instance (`lib/tenancy/resolve-cache.ts`, a best-effort optimisation, never needed for
  correctness): **30 s** for found stores, **10 s** for unknown hosts/slugs (they must be cached because unknown hosts
  are the cheapest way to exhaust a per-IP limit, but only briefly: a tenant who just activated a domain waits at most
  ~10 s, not a minute), 5 s (or `Retry-After`) for failures, stale answers served up to 10 min while the API fails,
  in-flight de-duplication, bounded to 500 entries. Entries are keyed by the full `host` + `slug` query, so a store is
  never served for another host. The shared layer across serverless instances is the **API's CDN cache**
  (`/v1/public/resolve` sends `s-maxage=30` when found, `s-maxage=10` when not).
  The fetch also asks for Next's data cache (`next: { revalidate: 30, tags: ['host:<host>' | 'slug:<slug>'] }`), but
  that was **verified to do nothing inside `proxy.ts`** (`next start`: every lookup reached the API; Next also stores only
  `200` responses, so a 404 could never be cached this way). It is harmless and kept for the day it works; nothing
  depends on it.
- `storeHref(ctx, path)` (`lib/tenancy/store-href.ts`) is the only link builder (client components use
  `useStore().href`).

## Why buyer actions go from the browser straight to the API

The API's rate limits are **per client IP** (reads 120/min, checkout and payment links 10/min). If quote, checkout,
tracking and payment-link calls were proxied through this server, every buyer would share its IP and ten checkouts per
minute would block the whole platform. So `quote`, `checkout`, `orders/:token` and `payment-link` are fetched by the
browser from `NEXT_PUBLIC_API_URL` (the API answers CORS for the stores' custom domains, the platform
domain and localhost; `Retry-After` is exposed to the browser and shown to the buyer). Only catalog and profile
**server-side rendering** uses this server's IP, through Next's data cache (`revalidate: 30` products, `60` profile,
tag `store:<slug>` / `products:<slug>`), so it barely consumes the quota. 429/5xx during SSR render a friendly retry
page (never a crash, never a build failure); product cards do not prefetch for the same reason.

Operational consequence: the API must see the **real client IP**. Behind a VPS edge that is `TRUST_PROXY_HOPS` on the
API; for the storefront's own server-side calls see "Trusted frontend headers" below.
`NEXT_PUBLIC_API_URL` is inlined at build time.

### Trusted frontend headers (server-side calls)

Server-side calls leave from the storefront's egress IP (shared by every visitor on Vercel), which would exhaust the API's
per-IP limit. With `FRONTEND_TRUST_TOKEN` set (`lib/api/trusted-headers.ts`, `lib/server/trusted-frontend.ts`):

- **Every server-side call** (the proxy's `resolve`, cached catalog reads in server components, sitemap) sends
  `X-Frontend-Token: <token>` **alone**: the API counts it in a separate, generous shared bucket
  (`FRONTEND_RATE_LIMIT_PER_MINUTE`, default 6000). The token is a constant, so Next's fetch cache key is the same for every
  buyer: verified with a counting API, two buyers loading the same store page made one profile and one catalog request
  (the data cache works in server components, not in `proxy.ts`, see above).
- **Per-buyer dynamic calls** add `X-Client-Ip: <buyer IP>` next to the token and the API uses that IP's bucket instead:
  catalog **search** (`?q=`, `cache: 'no-store'`) and the **design-preview** lookup. The address would vary the fetch cache
  key, so it is never added to cached reads. Without a trustworthy address these calls fall back to the token alone.
  Order tracking by token (and quote, checkout, payment link) runs **in the browser** against the API, so it carries neither
  header (nothing from the browser, ever; the token is server-only and not in the bundle). A future server-side per-buyer
  call should pass `trustedFrontendHeaders()`. The API never uses the generous bucket for checkout-type limiters.
- **Client IP source:** on Vercel (`VERCEL` set) `x-vercel-forwarded-for` (authoritative: Vercel writes it and does not forward
  client-supplied addresses; `x-forwarded-for` carries the same value but is overwritten by a proxy placed in front of
  Vercel, e.g. Cloudflare), falling back to the first `x-forwarded-for` entry. Self-hosted: first `x-forwarded-for` entry, only with
  `TRUST_FORWARDED_FOR=true`. Anywhere else (`next start` without a proxy, dev): no address.
- The value must be **one** valid IPv4/IPv6 address (no list, port, brackets, zone); garbage is dropped, never replaced by a
  later entry. Without `FRONTEND_TRUST_TOKEN` **no header at all** is sent.
- A 404 is never kept by Next's data cache, so a flood of unknown product ids still reaches the API, but in the shared
  trusted bucket: keep a WAF/rate limit in front (Vercel Firewall).

## Catalog, result count and pagination

`GET /v1/public/stores/:slug/products` returns a plain array plus an `X-Total-Count` header (matches for `q`, ignoring
paging). The server-side client returns `{ items, total }`; `total` is `null` when the header is missing or malformed
(older API, a proxy dropping it), and nothing breaks. The catalog asks for 25 rows per 24-item page: the extra row tells
whether a next page exists when there is no total.

- **With a total:** "N produtos" (pt-BR plural, `1.234`) next to the heading, "página X de Y", and a numbered pager
  (`lib/pagination.ts`, `components/store/pagination.tsx`): previous, first, last and the current page with its
  neighbors, ellipses for skipped ranges, `aria-current="page"`, `aria-label`s, 44px targets. Previous/next only exist
  when that page exists; the search term (and `?preview=`) is kept on every link.
- **Without a total:** no count, only previous/next from the has-more flag plus "Página N".
- **Out-of-range page** (`?pagina=99` with 3 pages): an explanation and a link to the last page, no dead pager.
- **SEO:** each page is canonical to itself (page 1 is the plain store URL), `rel=prev/next` (Next `pagination`
  metadata) only point to existing pages, search results and out-of-range pages are `noindex`. The sitemap stops
  paging as soon as the total is reached.

`FAKE_NO_TOTAL=1 node scripts/fake-api.mjs` omits the header to exercise the fallback.

- Cart: `[{productId, quantity}]` in `localStorage` (`sf:cart:<slug>`), a `useSyncExternalStore` store (cross-tab sync,
  survives corrupt JSON, 1..1000 per line, 50 lines, in-memory fallback if storage fails). Prices only come from
  `quote` (debounced); on a 400 the lines are checked one by one with `GET product`, vanished products are dropped and
  the buyer is told. A transient error (429, network) never empties the cart.
- Checkout: validates name, e-mail and/or BR phone (mask, DDD, `+55`), notes ≤ 1000, and the **delivery** choice:
  "Receber (entrega no Brasil)" (default) or "Retirar com a loja" (sends no `shippingAddress`). The address form
  (recipient, CEP with mask and no lookup, street, number, optional complement, neighborhood, city, UF select) mirrors
  the API's rules (`lib/checkout/address.ts`); the recipient follows the buyer's name until the buyer types another.
  If the API still rejects a field (`shippingAddress.postalCode must have 8 digits`...), the message is mapped to a
  pt-BR error under that field. The draft (choice + address, recipient only when customized) is kept in `localStorage`
  (`sf:address:<slug>`, separate from the order token) and cleared after a successful order.
  `Idempotency-Key` is generated
  once per attempt and kept in `sessionStorage`; a retry of the same payload reuses it, **any change** (cart, contact,
  address, notes) gets a new key because the API replays the *original* order for a repeated key. On success the order token is
  saved in `localStorage` (`sf:order:<slug>`) **first**, then the cart is cleared, then the buyer goes to the payment
  `checkoutUrl`, or to `/pedido/<token>` with an explanation when `paymentIssue` is `not_available`/`gateway_error`
  (or when the token could not be saved on this device).
- **Stores without a payment gateway** (`onlinePayments: false` on the profile, the checkout answer and the order page; a
  missing field, as from an older API, means `true`): the button reads “Fazer pedido” instead of “Pagar R$ …” (the quoted total), there is
  never a payment redirect, the buyer lands on `/pedido/<token>?aviso=em-verificacao` (“Pedido recebido — em verificação”,
  with the tracking link), and the order page shows a `pending_payment` order as “Em verificação” with no “Pagar agora”.
  Fake API: `FAKE_NO_GATEWAY=1`.
- Order page: timeline, items, total, payment (“Pagar agora” via the payment `checkoutUrl` or `POST payment-link`),
  the delivery address with the recipient (or “Retirada com a loja” when the order has none), manual “Atualizar”, no polling.
  - **Shipments** (`shipments[]`): one card each with status, carrier, tracking code (copy button), forecast and the items
    that travel in it. When `trackingUrl` is present, “Rastrear na transportadora” opens the carrier page in a new tab
    (`rel="noopener noreferrer"`; only `https:` links are kept, anything else is dropped at the API boundary).
  - **Shipment timeline** (`events`, newest first): an ordered list with `<time>` elements; the status is always written
    out (“Em trânsito”, “Entregue”…), the latest event is marked “Mais recente” (never color alone). Past 5 events the rest
    folds into a native `<details>`. Events are sorted defensively and malformed ones are dropped, not the order.
  - **Refund banner** (`refund`): “Reembolso em andamento” / “Reembolso parcial” / “Reembolso concluído” with a polite
    explanation, the amounts (total, already returned, in progress) and the net paid. Payment status copy covers
    `partially_refunded` and `refunded`.
  - Older API versions (no `trackingUrl`, `events` or `refund`) still render: missing means none; unknown extra fields are ignored.
  - A **suspended** store is answered by the API with the same 404 as an unknown one, so the storefront shows the same
    “Loja não encontrada” page (no hint about the reason; covered by `suspended-store.test.ts`).
  - Fake API: `curl -X POST "http://localhost:3001/__pay"` marks orders paid (shipments with tracking link and events);
    `curl -X POST "http://localhost:3001/__refund?mode=pending|partial|full|none"` sets a refund.

## Store test mode

A store whose payment gateway uses a **sandbox key** is in test mode: `GET /v1/public/stores/:slug` has `testMode: true`, and
the checkout answer and `GET /v1/public/orders/:token` carry `isTest: true` for orders placed while it was on. Both fields are
optional for the storefront (`schemas.ts`): absent, `null` or anything but a literal `true` means `false`, so an older API keeps
working. Copy and colors live in `lib/test-mode.ts`, the components in `components/store/test-mode.tsx`.

- **Store-wide banner** (`testMode`): "Loja em modo de teste: nenhuma compra aqui é real e nenhum pagamento será cobrado" on every
  page of the store (catalog, product, cart, checkout, order). `role="status"`, no close button, literal dark-on-amber colors
  (like the preview banner, independent of the store theme, ≈ 10:1). It sits at the top of the page, **outside** the sticky
  header, so it scrolls away instead of eating the viewport on phones; with `?preview=` it stacks above the sticky preview
  banner + header.
- **Checkout:** above the "Pagar R$ …" button, "Este é um pedido de teste. Use os dados de pagamento de teste informados pela loja."
  The storefront collects no card data: payment happens on the gateway's page.
- **Order page:** a prominent "Pedido de teste" section when the order's `isTest` is true, **even if the store is live again**
  (the order keeps its mode). The profile's `testMode` is cached up to 60 s, so the banner can lag a mode change by that long.
- **SEO:** the layout's metadata sets `robots: noindex, nofollow` for the whole store; canonicals are untouched. The store's
  `sitemap.xml` stays valid but lists no URL (and makes no catalog reads), and `robots.txt` drops its `Sitemap:` line while keeping
  `Allow: /` (crawlers must fetch a page to see its `noindex`). Covered by `src/lib/test-mode.test.ts`.
- **Fake API:** `FAKE_TEST_MODE=1 node scripts/fake-api.mjs`, or `curl -X POST "http://localhost:3001/__testmode?on=1|0"` while it
  runs (existing orders keep the mode they were created in). `FAKE_OMIT_TEST_FIELDS=1` removes both fields.

## Store themes and design preview

`GET /v1/public/stores/:slug` returns `theme: StoreTheme | null`. **`null` keeps the classic look exactly as before**
(accent derived from `primaryColor`; nothing else changes). With a theme, the storefront renders it with server
components only: no new dependencies, no webfonts, no third-party requests, no JavaScript for the static parts.

- **Tokens** (`lib/theme/tokens.ts`): the palette becomes CSS variables on the store root (`--brand`, `--sf-bg`,
  `--sf-surface`, `--sf-text`, `--sf-muted`, ...) with a computed `onPrimary` (black/white by contrast), `accent` falling
  back to `primary`, and every text/brand/danger color forced to WCAG AA against the real backgrounds. The root gets the
  `store-themed` class, which re-points the Tailwind palette and radius variables (`bg-white`, `text-gray-*`,
  `border-gray-*`, `rounded-lg/xl`) to those tokens, so product, cart, checkout and order pages (buttons, inputs,
  cards, focus rings) follow the theme without per-component code. Stores without a theme do not get that class.
- **Radius** none 0 / sm 4px / md 8px / lg 16px / full (pill buttons, 24px cards, 12px inputs). **Density**
  compact/comfortable/spacious scale grid gaps, card padding and section rhythm (`comfortable` = classic spacing).
  **Fonts** (`fontPair`): system stacks only (`modern-sans`, `classic-serif`, `humanist`, `rounded`, `elegant`,
  `tech`), headings may differ from body.
- **Layouts:** `header` left/centered/minimal (search in a native `<details>`), `hero` none/banner/split/centered
  (composed from logo, brand color blocks and the theme's headline/subheadline/CTA; the CTA links to `#produtos`),
  `grid` grid-2/3/4/list, `card` flat/bordered/shadow/overlay (name and price over the image on a dark gradient),
  `footer` simple/columns. Home `sections` (`featured`, `about`, `benefits`, `contact`) render after the hero in the
  given order, only on the first, unfiltered catalog page; a section without content is dropped (`about` falls back to
  the store description). Components: `components/theme/*`, `components/store/*`.
- **Plain text only:** every theme string is parsed (markup characters removed, lengths capped) and rendered as React
  text, never as HTML. Unknown enum values fall back to defaults; an unusable theme becomes `null`.

### Preview mode (`?preview=<token>`)

The dashboard opens any store page with `?preview=<token>` in an iframe to show an **unsaved** design.

1. The proxy validates the token's shape and hands it to the pages in the `x-storefront-preview` request header (it
   always overwrites that header, so a client cannot forge it). Pages never read `searchParams` for this, so a preview
   does not change how normal requests are rendered or cached; the catalog/profile data cache is unaffected.
2. The layout resolves the token with `GET /stores/:slug/theme-preview?token=` (`cache: 'no-store'`, once per
   request) and renders with that theme, a sticky banner "Pré-visualização do design (não salvo)", `noindex`
   (meta + `X-Robots-Tag`) and `Cache-Control: no-store`.
3. Every internal link, form and redirect keeps `?preview=` (`storeHref`, `useStore().href`, the search form's hidden
   field), so navigating inside the iframe keeps the theme. Canonical URLs and sitemaps never include it.
4. Invalid or expired token (401, or a malformed one): the normal published store plus a dismissible notice "Link de
   pré-visualização expirado" (and no preview on links). Other API failures show a similar "could not load" notice.
5. **Framing:** only responses to requests with `?preview=` can be embedded: the proxy sets
   `Content-Security-Policy: frame-ancestors 'self' <DASHBOARD_ORIGINS>` and no `X-Frame-Options`. Everything else keeps
   `frame-ancestors 'none'` + `X-Frame-Options: DENY` (the generic rule in `next.config.ts` skips `?preview` requests).
   `DASHBOARD_ORIGINS` is read at runtime; entries that are not plain http(s) origins are ignored.

Try it locally: `FAKE_THEME=night node scripts/fake-api.mjs` serves a saved dark theme; `?preview=ok-night`,
`?preview=ok-linen` and `?preview=ok-hostile` (markup in every text) preview the other themes, any other token is a 401.

## Security and performance

- Headers (`next.config.ts` -> `src/lib/security/headers.ts`, tested): `Strict-Transport-Security`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` (camera, microphone, geolocation, usb off),
  `X-Permitted-Cross-Domain-Policies: none`, and a CSP (`default-src 'self'`, `connect-src 'self' <API origin>` plus the
  Sentry ingest origin when `NEXT_PUBLIC_SENTRY_DSN` is set,
  `img-src 'self' data: blob: https:`, `object-src 'none'`, `base-uri`/`form-action 'self'`, `frame-ancestors 'none'`)
  plus `X-Frame-Options: DENY`. `img-src` allows any https host because tenants' images are arbitrary https URLs
  (`IMAGE_OPTIMIZE_HOSTS` only controls which hosts use the optimizer). **Clickjacking exception:** the two framing
  headers are skipped for requests with `?preview=`; the proxy gives those responses `frame-ancestors 'self'
  <DASHBOARD_ORIGINS>` (see above). Order routes
  get `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex` and `no-store` (config + proxy), plus `noindex` metadata.
  Inline scripts are allowed (`'unsafe-inline'`) because Next hydration needs them; there are no third-party scripts.
- Product/store text is plain text: rendered by React with `whitespace-pre-line`, never as HTML. JSON-LD escapes `<`.
  The accent color is validated as `#rrggbb` and set as CSS variables on one element (never in a `<style>`); the
  foreground is black/white by WCAG contrast and brand-colored text is darkened to 4.5:1.
- API responses are validated with zod at the boundary; logos/images must be `https:`, payment URLs `http(s):`.
- **Images:** tenants' images are arbitrary https URLs, so `images.remotePatterns` is *not* opened to `**` (that would
  make the Next optimizer an open image proxy on our CPU and bandwidth). Images render with `next/image` `unoptimized`
  in a fixed aspect-ratio box (no layout shift, lazy except the first row), and hostnames you list in
  `IMAGE_OPTIMIZE_HOSTS` go through the optimizer. Anything else, including hosts you did not list, keeps rendering
  (unoptimized); SVGs are never optimized (the optimizer rejects them). On Vercel optimized images are billed
  (see "Deploying on Vercel"); empty `IMAGE_OPTIMIZE_HOSTS` disables optimization entirely.
  - **Platform storage (Supabase public bucket):** product images uploaded through the platform are served from
    `https://<project-ref>.supabase.co/storage/v1/object/public/<bucket>/...`. List the host (no scheme, no path) when
    you build: `IMAGE_OPTIMIZE_HOSTS=<project-ref>.supabase.co` (several hosts: comma-separated; Docker:
    `--build-arg IMAGE_OPTIMIZE_HOSTS=<project-ref>.supabase.co`). The CSP already allows any https image.
    Without it the images still render, just at their original size.
- All data pages are rendered per request (they depend on the host header) while the catalog/profile **data** is
  cached by Next (`revalidate` 30/60 s; searches with `?q=` are the exception: `no-store`, rate limited per buyer through the trusted
  headers); `next build` never calls the API. Theme rendering adds no client JavaScript.

## Deploying on Vercel

**Vercel is the primary target**: one Vercel project serves every tenant (the platform host `ponteguai.com.br/<slug>`
in path mode, plus tenants' custom domains, which the API attaches to this project through Vercel's domains API). The
API and the public MCP stay on a VPS. Docker/standalone (below) remains a supported fallback.

1. **Project settings.** Import the repo, framework preset *Next.js* (also pinned in `vercel.json`), root directory =
   this folder (the repo root if the storefront is its own repo), Node 22.x. Build/install commands stay the defaults (pnpm is
   detected from `pnpm-lock.yaml`).
2. **Environment variables** (Production, and Preview if you want previews to work):

   | Variable | Value |
   | --- | --- |
   | `API_URL` | the public URL of the API on the VPS (`https://api.ponteguai.com.br`; there is no internal network on Vercel) |
   | `NEXT_PUBLIC_API_URL` | the same URL (build time: **redeploy** after changing it) |
   | `PLATFORM_DOMAIN` | `ponteguai.com.br` (must equal the API's `PLATFORM_DOMAIN`) |
   | `DASHBOARD_ORIGINS` | e.g. `https://painel.ponteguai.com.br` (design-preview iframe) |
   | `LEGAL_PRIVACY_EMAIL` | the privacy contact shown on `/privacidade` and `/termos`; optionally `LEGAL_COMPANY_NAME`, `LEGAL_COMPANY_CNPJ`, `LEGAL_COMPANY_ADDRESS`, `LEGAL_JURISDICTION` (runtime) |
   | `IMAGE_OPTIMIZE_HOSTS` | optional, e.g. `<project-ref>.supabase.co` (build time) |
   | `FRONTEND_TRUST_TOKEN` | same secret as the API's `FRONTEND_TRUST_TOKEN`, 32+ characters; mark it *Sensitive* |
   | `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | optional, the `storefront` project's DSN and e.g. `production`; one value for server, edge and browser, build time: **redeploy** |
   | `SENTRY_TRACES_SAMPLE_RATE` | optional, default `0` |
   | `SENTRY_AUTH_TOKEN` | optional, build-time source map upload; mark it *Sensitive* |

   Do not set `VERCEL`, `PORT` or `HOSTNAME`. `TRUST_FORWARDED_FOR` is not needed on Vercel.
3. **Domains.** Add the platform apex `ponteguai.com.br` and `www.ponteguai.com.br` to the project (Settings → Domains).
   **No wildcard** is needed (nothing is served from `<x>.ponteguai.com.br`). Tenants' custom domains are **not** added by
   hand: the API adds, verifies and removes them (`VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID` on the API side).
4. **Function region.** `vercel.json` sets `regions: ["gru1"]` (São Paulo, `sa-east-1`; Vercel's default is `iad1`), close
   to a Brazilian VPS. Hobby allows a single region.
5. **Plan.** Use **Pro**: Hobby is for non-commercial use and limited to 50 domains; Pro has no such cap.
6. **Unattached hosts.** A request for a hostname that is not attached to the project is answered by Vercel's edge
   (`DEPLOYMENT_NOT_FOUND`) and **never reaches this app**, so a stranger's domain pointed at Vercel cannot make the
   proxy look anything up. For hosts that *are* attached, the proxy resolves them as described above (an inactive or
   removed domain is a 404).
7. **Health.** `GET /api/health` stays public (any `Host`, never calls the API).

What is Vercel-specific in the code: `next.config.ts` skips `output: "standalone"` when `VERCEL` is set (Vercel builds its
own serverless output); `proxy.ts` runs on Next 16's Node.js runtime as a function and relies on no process-global state for
correctness (its in-memory resolve cache is only an optimisation, per instance); nothing writes to the filesystem and no
background timers exist. Security headers stay in `next.config.ts`, so no `headers` block in `vercel.json`; no cron jobs.

**Image optimization trade-off.** On Vercel every image served through `next/image` optimization is billed against the
plan's usage. Only hosts listed in `IMAGE_OPTIMIZE_HOSTS` are optimized, everything else (all tenant URLs) is already
`unoptimized`. To switch optimization off entirely leave `IMAGE_OPTIMIZE_HOSTS` empty (the default): images render
as-is at their original size, at no optimization cost.

Not verified by this repo's tests: an actual Vercel deployment (see Known limitations).

## Self-hosting (Docker)

Fallback when not on Vercel. Without `VERCEL` the build uses `output: "standalone"`.

1. **DNS.** Point `PLATFORM_DOMAIN` and `www.PLATFORM_DOMAIN` at the edge (no wildcard). Tenants' custom domains are a
   **CNAME** to a host you control; the API stores/verifies them (`/stores/:id/domains`).
2. **Edge/TLS** (on-demand certificates for custom domains; example with Caddy):

   ```caddyfile
   {
     on_demand_tls { ask http://127.0.0.1:9123/internal/domains/allowed }
   }
   # Caddy's `ask` cannot send headers, but the API requires X-Internal-Token: a tiny internal hop adds it
   http://127.0.0.1:9123 {
     bind 127.0.0.1
     reverse_proxy api:3001 { header_up X-Internal-Token {env.INTERNAL_API_TOKEN} }
   }
   https:// {
     tls { on_demand }
     header -x-middleware-rewrite   # Next adds it on rewrites and it names the internal /s/ path
     reverse_proxy storefront:3000  # keeps the original Host header (the Docker image listens on 3000)
   }
   ```

   The API answers `200` only for hostnames that belong to a store's verified custom domain, `404`
   otherwise (and for the platform host and every `<x>.<platform>` host).
3. **Keep the `Host` header** when proxying: the whole routing depends on it. With a platform domain set, all generated
   public URLs (canonical, sitemap, redirects) are `https://`.
4. Set `API_URL` (internal), `NEXT_PUBLIC_API_URL` (public, at build), `PLATFORM_DOMAIN` (same value as the API). Optionally
   `FRONTEND_TRUST_TOKEN` + `TRUST_FORWARDED_FOR=true`, **only** if your proxy overwrites `X-Forwarded-For` with the real
   client address (otherwise leave `TRUST_FORWARDED_FOR` unset and the storefront sends no client IP).
5. Health: `GET /api/health` (any `Host`, returns `{"status":"ok"}`, never touches the API). Run with `pnpm build` then
   `pnpm start` (port 3002), or with Docker (below).

### Docker

```powershell
docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t ponteguai-storefront .
docker run -p 3000:3000 -e API_URL=http://api:3001 -e PLATFORM_DOMAIN=loja.example.com `
  -e DASHBOARD_ORIGINS=https://painel.example.com ponteguai-storefront
```

Multi-stage (`deps` → `build` → `runner`), Node 22 Alpine, Next `output: "standalone"`, runs as the non-root user
`nextjs` on port 3000 with `NODE_ENV=production`, and has a `HEALTHCHECK` on `/api/health`. **`NEXT_PUBLIC_API_URL` is a
build argument** (it is inlined in the bundle and the CSP, as are `NEXT_PUBLIC_SENTRY_DSN` and
`NEXT_PUBLIC_SENTRY_ENVIRONMENT`): build one image per API origin; the runtime variables
(`API_URL`, `PLATFORM_DOMAIN`, `DASHBOARD_ORIGINS`, `DEV_STORE_SLUG`,
`SENTRY_TRACES_SAMPLE_RATE`) can change per container. To upload source maps, pass the token as a BuildKit secret
(`docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN ...`), never as a build argument. The pnpm version in the
Dockerfile (`PNPM_VERSION`) must match `packageManager` in `package.json`.

## CI

`.github/workflows/ci.yml` (Node 22, pnpm from `packageManager`, dependency cache, concurrency with
cancel-in-progress, `contents: read` only):

- **quality:** `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test:coverage` (fails under the thresholds, uploads
  `lcov.info` and the HTML report as the `coverage` artifact), `build` with a dummy `NEXT_PUBLIC_API_URL`.
- **docker:** builds the image (no push), starts it and checks `/api/health` with an arbitrary `Host`.
- **e2e:** checks this repository and `ponteguai-api` out side by side (secret `REPOS_TOKEN`: read access to the API repository), starts the
  API backend and runs the Playwright suite in `e2e/` against `next dev` (see [End-to-end](#end-to-end-playwright)).

`codeql.yml` runs CodeQL (`security-extended`) on pushes and pull requests to `dev` only (results in the job summary and the `codeql-results` artifact: uploading to the Security tab needs GitHub Code Security on a private repository); `dependabot.yml` updates npm
(minor/patch grouped), GitHub Actions and Docker weekly. Locally, `pnpm-workspace.yaml` sets `pmOnFail: ignore` so pnpm
does not try to download the pinned version from a user-level registry that may be unreachable.

## Tests

`pnpm test` (vitest, 529 tests, 156 of them for the documentation site): the documentation suites compile every guide and manual page and check
them against the OpenAPI copies (see `src/docs/README.md`); the rest covers security headers and the `?preview=` framing exception, the proxy (preview headers,
spoofed headers, `/api/health` bypass, documentation paths only on the platform host), host classification and store resolution (platform/path/custom/dev, `www`, platform subdomains as unknown hosts,
ports, case, reserved/malformed hosts, negative caching, stale fallback), redirect decisions, `storeHref`, cart reducer
and storage (corrupt/failing storage, limits), quote recovery, money/phone/e-mail/wa.me/color, checkout validation,
idempotency-key lifecycle (address included), delivery address validation, CEP/UF formatting, API-error-to-field mapping,
draft storage, order-token storage, API client error mapping against an in-process fake API server
(`src/test/fake-api.ts`), SEO helpers, JSON-LD escaping, theme parsing/tokens (CSS variables, fonts, radius, density,
AA contrast), home sections and hero fallbacks, preview token and link propagation, CSP/frame-ancestors builders, and
server-rendered component tests per layout variant (header, hero, card/grid, footer, sections) that check structure and
that hostile strings stay escaped.

### End-to-end (Playwright)

`e2e/` holds the browser suite of the storefront (catalog, cart, checkout, order tracking, themes and `?preview=`, tenancy by path / host /
custom domain, suspended stores, mobile, accessibility, uploads, store test mode). It runs against the **real API and Postgres**, which live in
`../ponteguai-api/e2e` (the repositories must be side by side) together with fakes of Pagar.me, Vercel, SMTP, Clerk and the LLM:

```powershell
pnpm e2e:backend:up    # in this repo: runs `pnpm e2e:up` in ..\ponteguai-api (database, API, fakes, seed; 1.5-3 min)
pnpm e2e               # Playwright starts `next dev` on :3302, warms it up and runs e2e/specs
pnpm e2e:backend:down
pnpm e2e:typecheck; pnpm e2e:lint
```

Do not run it together with `pnpm dev` (both use `.next/`). Setup of the embedded Postgres, the stack's ports and conventions:
[ponteguai-api/e2e/README.md](../ponteguai-api/e2e/README.md). `e2e/` is excluded from `tsc`, ESLint and the Docker context of this repository.

### Coverage

`pnpm test:coverage` runs the tests with V8 coverage and writes `coverage/` (git-ignored): a text table, `lcov.info`
and an HTML report (`coverage/index.html`). It covers `src/**` except tests, `src/test` and the Next.js route files
(`src/app/**`, framework glue checked by `next build`) and the documentation components (`src/docs/components`). Thresholds live in `vitest.config.mts` and are enforced only by
this command (so CI), not by plain `pnpm test`. Measured on 2026-12-09: statements 78.05 %, branches 73.07 %,
functions 71.96 %, lines 78.58 %; thresholds (65 / 60 / 55 / 65) are unchanged. Raise them when coverage
grows. The largest untested areas are the client views (cart, checkout, order) and `src/lib/server/store.ts`.

## Known limitations

- Not exercised against the real API/Postgres by the unit tests (by design): contract taken from the API source and OpenAPI. The `e2e/` suite does exercise it.
- No cache invalidation endpoint: catalog changes show up within 30 s (products) / 60 s (profile). The tags
  (`store:<slug>`, `products:<slug>`) are ready for a `revalidateTag` webhook.
- The proxy's resolve cache is per instance and best-effort (Next's data cache does not apply inside `proxy.ts`); the shared
  layer is the API's CDN cache. Flooding random slugs/hosts from many IPs can still use the server IP's read quota. Put a
  WAF/rate limit in front of the edge (Vercel Firewall on Vercel).
- Not verified on a real Vercel deployment: that `proxy.ts` and the trusted-IP headers behave as documented there, that
  `output` skipped on Vercel builds cleanly there, that pnpm 12 is accepted by Vercel's build image, and the region/plan
  limits. Run through "Deploying on Vercel" on a preview deployment before go-live.
- Product names of items that vanished from the catalog are unknown (the cart stores ids only): the notice says
  “um produto”.
- Sitemap lists at most 2000 products (20 API pages) to bound API reads.
- Next adds `x-middleware-rewrite` to rewritten responses when self-hosted; strip it at the edge (see Caddy above).
