# Architecture

*Context, containers, the checkout flow, multi-tenancy, encryption, trust boundaries and the main decisions behind the platform.*

> **Source.** `ponteguai-infra/docs/architecture.md` is the source of truth for the architecture and the ADRs; this page is a condensed adaptation of it plus the READMEs of the product repositories, so when they disagree the infra document wins (and this page should be fixed). Items marked *hardening* (Redis rate limits, the Postgres AI queue, health, metrics) are described from the code and READMEs and have not been exercised against live services here. The hosting layout below (frontends on Vercel, API on a VPS) has not been exercised against real Vercel, Cloudflare or Supabase accounts either. Not verified: the infra document and its `deploy.md` and `env-matrix.md` still list the documentation site as a third Vercel project on `docs.`; that predates the merge of the documentation site into the storefront and is corrected here, not there.

**Hosting layout.** There are **two frontends**, both on **Vercel**: the **storefront** and the **dashboard** (`app.`). The storefront also serves the **public documentation site** at the platform domain root (landing page, `/docs`, `/manual`, `/reference/public`); the documentation is no longer a separate frontend and there is no `docs.` host. Only the **api** (with the authenticated MCP, webhooks and AI worker) and the **public MCP server** run on a VPS in São Paulo (Docker Compose + Caddy). **Supabase** (São Paulo) holds Postgres and Storage.
**Cloudflare** provides the authoritative DNS (every record is DNS only, including `api.` and `mcp.`, which point straight at the VPS) and inbound e-mail routing. Caddy obtains Let's Encrypt certificates for `api.` and `mcp.` by itself; the Cloudflare proxy in front of them is an optional, later hardening step. Tenants' custom domains are attached to the storefront's Vercel project by the API through Vercel's domains API. The frontends' Docker images remain a self-hosting fallback.

**LLM and shared state.** The LLM is reached through the **Vercel AI Gateway** by default (`LLM_API_URL` defaults to `https://ai-gateway.vercel.sh/v1`, model ids are `provider/model`); any other OpenAI-compatible endpoint can replace it. Rate limits are shared through **Redis** (`REDIS_URL`, `rediss://` for TLS): Upstash is the managed option and a compose profile is the self-hosted one. Without `REDIS_URL` limits are per process, which is only right with a single api instance.

## Context

```mermaid
flowchart LR
  owner["Tenant staff<br/>(owner, admin, operator, support)"]
  buyer["Buyer<br/>(anonymous)"]
  wa["Buyer on WhatsApp"]
  ai["AI assistant user<br/>(Claude, Cursor, VS Code)"]

  subgraph platform["Ponteguai platform"]
    core["dashboard + storefront (with the docs site) + api + mcp"]
  end

  clerk["Clerk<br/>(authentication)"]
  stripe["Stripe<br/>(platform billing)"]
  pagarme["Pagar.me<br/>(tenant's own account)"]
  evo["Evolution API<br/>(WhatsApp gateway)"]
  llm["Vercel AI Gateway<br/>(OpenAI-compatible: OpenAI, Gemini, ...)"]
  mail["SMTP providers<br/>(Brevo, Mailjet, Resend, SendPulse, generic)"]
  vercel["Vercel<br/>(frontends hosting, domains API,<br/>certificates for tenant domains)"]
  cf["Cloudflare<br/>(authoritative DNS, DNS only,<br/>inbound e-mail routing)"]
  supa["Supabase / Postgres"]
  redis["Redis<br/>(shared rate limits, Upstash or compose)"]
  owner --> core
  buyer --> core
  wa --> evo --> core
  ai --> core
  ai -->|"OAuth sign-in and consent"| clerk
  core --> clerk
  core --> stripe
  core --> pagarme
  core --> evo
  core --> llm
  core --> mail
  core --> vercel
  core --> cf
  core --> supa
  core --> redis
```

Ponteguai never holds funds: buyers pay the **tenant's own Pagar.me account**. The platform earns a Stripe subscription plus a percentage of each tenant's revenue, added to the renewal invoice.

## Containers

```mermaid
flowchart TB
  subgraph internet["Internet"]
    b1["Browsers"]
    mcpc["Public MCP clients<br/>(AI building a storefront)"]
    aic["AI clients with a signed-in user<br/>(Claude, Cursor, VS Code)"]
    prov["Provider webhooks<br/>(Clerk, Stripe, Pagar.me, Evolution)"]
    clerk["Clerk<br/>(OAuth server)"]
  end

  subgraph cfz["Cloudflare"]
    cfdns["Authoritative DNS<br/>(every record DNS only: no proxy)"]
  end

  subgraph vercel["Vercel (Sao Paulo)"]
    dash["dashboard (Next 16)<br/>app."]
    sf["storefront (Next 16)<br/>apex, www., every tenant domain<br/>+ public docs site (/docs, /manual,<br/>/reference/public)"]
  end

  subgraph host["VPS Sao Paulo (compose)"]
    caddy["Caddy :80/:443<br/>fixed hostnames, Let's Encrypt,<br/>client IP = TCP peer"]
    api["api (NestJS)<br/>:3001<br/>includes the authenticated MCP at /mcp"]
    mcp["mcp (public, read-only)<br/>:3100"]
    evo["evolution<br/>(profile whatsapp)"]
  end

  redis[("Redis<br/>(Upstash or compose profile;<br/>needed with a second api instance)")]
  llm["Vercel AI Gateway<br/>(LLM_API_URL)"]
  vapi["Vercel REST API<br/>(project domains)"]
  db[("Postgres / Supabase<br/>RLS, role platform_app")]

  b1 -->|"DNS lookup"| cfdns
  b1 --> dash
  b1 --> sf
  mcpc --> caddy
  aic -->|"api.DOMAIN/mcp<br/>Bearer token"| caddy
  aic -. "OAuth consent (browser)" .-> clerk
  prov --> caddy
  caddy -->|"api.DOMAIN (incl. /mcp, unmodified)"| api
  caddy -->|"mcp.DOMAIN"| mcp
  api -->|"verify OAuth token"| clerk
  dash -->|"server-side, Bearer + x-tenant-id"| caddy
  sf -->|"SSR + resolve<br/>X-Frontend-Token + X-Client-Ip"| caddy
  b1 -->|"quote / checkout / tracking<br/>(CORS, per-IP limits)"| caddy
  mcp -->|"public API only"| api
  api -->|"add / verify / remove domains"| vapi
  api --> db
  api -. "only with REDIS_URL" .-> redis
  api -->|"agents, design studio"| llm
  api <--> evo
```

| Container | Runs on | Role |
| --- | --- | --- |
| `api` (`ponteguai-api`) | VPS | All business logic, RLS enforcement, webhooks, e-mail, AI agents and billing, plus the **authenticated MCP server** (`/mcp`, OAuth through Clerk: see [Authenticated MCP](../content/docs/mcp/authenticated.mdx)) and the Vercel domains client. NestJS, hexagonal architecture, PostgreSQL with Drizzle. |
| `dashboard` (`ponteguai-dashboard`) | Vercel | Staff UI (pt-BR). Server-only API client and Server Actions: the Clerk token never reaches the browser. |
| `storefront` (`ponteguai-storefront`) | Vercel | One deployment serves every store and resolves the store from the path (`<platform domain>/<slug>`) or, on a custom domain, from the `Host` header. Stores have no platform subdomains. Holds every tenant domain (the API attaches them). It also serves the **public documentation site** (developer docs, the "Manual do lojista", the public API reference) at the platform domain root; the sources are `content/` in this repository. |
| `mcp` (`ponteguai-mcp`) | VPS | The **public**, read-only tools over the public API for AI assistants that build storefronts. No database, no credentials, no login. |
| `caddy` | VPS | TLS termination (public Let's Encrypt certificates, issued and renewed by Caddy), routing of `api.` and `mcp.`, one trustworthy `X-Forwarded-For` (the TCP peer) for the upstreams. No on-demand certificates: tenant domains are Vercel's. Optional later: a Cloudflare-proxy variant with an Origin CA certificate. |
| Redis | Upstash or the compose profile `redis` | Shared rate-limit counters, only needed with more than one api instance. Down: reads fail open, while checkout, payment links and AI design suggestions fail closed (`503`). |
| Postgres and Storage | Supabase | Single source of truth, with row-level security. |

Browsers call the API directly for buyer actions because its rate limits are per client IP. The storefront's **server-side** calls leave from Vercel's shared egress addresses, so the platform's own storefront identifies the buyer with a secret shared with the API (`X-Frontend-Token`) and a header that carries the buyer's address (`X-Client-Ip`, on per-buyer
calls); without the secret the API ignores both. On the VPS the API sees the real client through Caddy (`TRUST_PROXY_HOPS=1`; `2` only if the optional Cloudflare proxy is switched on).

## Checkout with the tenant's payment key

```mermaid
sequenceDiagram
  autonumber
  actor B as Buyer
  participant SF as storefront
  participant API as api
  participant DB as Postgres (RLS)
  participant PG as Pagar.me
  B->>SF: GET domain/slug (path mode) or the custom domain (the host decides the store)
  SF->>API: GET /v1/public/resolve?host=... (cached per instance, 30 s found and 10 s unknown, other names under the platform domain are 404)
  SF-->>B: SSR catalog (theme, products)
  B->>API: POST /v1/public/stores/{slug}/checkout (Idempotency-Key, CORS)
  API->>DB: tenant scope: server-side prices, customer, order pending_payment
  API->>DB: read payment_credentials (ciphertext)
  Note over API: decrypt with the KEK, AAD = tenantId:purpose
  API->>PG: create payment link with the tenant's secret key
  PG-->>API: link id and url
  API-->>B: order token (shown once, stored hashed) and checkoutUrl
  B->>PG: pays (card, Pix or boleto)
  PG->>API: POST /webhooks/pagarme/:storeId (Basic auth per store)
  API->>PG: re-read the order with the tenant key (never trust the payload)
  API->>DB: status, store and amount must match, then order = paid
  API-->>B: confirmation e-mail and the order page shows the new status
```

If the tenant has no credentials or Pagar.me fails, the order is still created and the response carries `paymentIssue`.

### Test mode

When the tenant saves its Pagar.me key, the API derives a non-secret `mode` from it (`sk_test_` prefix: `test`, anything else: `live`) and stores it in `payment_credentials.mode`. At checkout the order is created with `is_test` equal to the store's **current** mode (the same transaction that reads the credentials), exposed as `isTest`; the public profile carries `testMode`. Orders created by staff, from order requests, or in stores without credentials are always live.

The flag is a snapshot: it is never rewritten, so switching keys leaves history alone and a refund follows its order. Revenue figures, the admin GMV and the revenue-fee base exclude test orders; they are counted apart. Buyer e-mails are still sent, prefixed `[TESTE] `. See [Dashboard API: Test mode](./dashboard-api.md#test-mode).

## Multi-tenancy and row-level security

- Tenants and memberships live in the platform database (not Clerk Organizations). Roles: `owner`, `admin`, `operator`, `support`; the role is read from the database on every request.
- Every tenant table has `tenant_id`, `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy on `app_current_tenant()`, which is **null (no rows) when unset**: it fails closed.
- Each use case runs inside a tenant transaction that sets `app.tenant_id` (transaction-local). Code outside a scope cannot query.
- A few flows legitimately cross tenants (listing one's own tenants, identity sync, resolving a store by host or slug, webhooks, order tokens). They use explicit narrow policies, never `BYPASSRLS`.
- Child tables use composite `(tenant_id, id)` foreign keys, so a row can never reference another tenant's parent.
- Two database roles: the owner runs migrations; the runtime role `platform_app` is `NOSUPERUSER NOBYPASSRLS` with DML only. A test fails when a table with `tenant_id` lacks RLS.

```mermaid
flowchart LR
  req["HTTP request<br/>Bearer + x-tenant-id"] --> guard["Auth guards<br/>(JWT, membership, role from DB)"]
  guard --> uc["Use case"]
  uc --> runner["Tenant transaction runner"]
  runner --> tx["BEGIN; set app.tenant_id (local)"]
  tx --> rls["Queries filtered by RLS policies"]
  rls --> commit["COMMIT (settings vanish)"]
```

## Refunds

Refunds also go through the **tenant's own Pagar.me account**: the platform never moves sales money itself.

```mermaid
sequenceDiagram
  autonumber
  participant D as Dashboard (owner or admin)
  participant API as Ponteguai API
  participant DB as Postgres
  participant PG as Pagar.me (tenant key)
  D->>API: POST /v1/orders/{id}/refunds (Idempotency-Key)
  API->>DB: lock the order, check the amount, record a pending refund
  API->>PG: cancel the charge for the amount (outside the lock)
  PG-->>API: cards: canceled at once, Pix: pending_refund
  API->>DB: succeeded or failed, update the order and the payment, in one transaction
  PG-->>API: charge.refunded or charge.partial_canceled webhook (re-read, idempotent)
  API-->>D: refund, buyer e-mail once
```

- The order row is locked while the refund is validated, so concurrent requests cannot refund more than was paid.
- Boleto and orders paid outside the gateway answer `422 refund_not_supported`; the tenant refunds elsewhere and records a `manual` refund.
- The webhook reconciles against the charge's **absolute canceled total**, so money returned in the Pagar.me dashboard becomes an `external` refund and a replay never duplicates.
- A pending refund whose event never arrives is closed by platform staff (the [Admin API](./admin-api.md#resolving-a-stuck-refund)); that tool does not read the gateway.
- The fee base is net of refunds, and refunds after an invoice are not clawed back. It counts live orders only (test orders are excluded).

## Audit log and platform administration

- Every write appends an entry to an **append-only** `audit_logs` table in the same transaction (the runtime role cannot update or delete, a trigger blocks every role; retention is an operator job). See [Audit log](./audit-log.md).
- A **platform admin** is a Clerk user whose `publicMetadata.role` is `"admin"`, read by the API through Clerk's Backend API (cached 30 s, fails closed with `503` when Clerk cannot be asked); it is a Clerk role, not configuration. A signed-in non-admin gets `404` on `/v1/admin/*`, an admin call with `x-tenant-id` is `400` (checked after the role), the admin routes cannot read customers or orders, and there is no impersonation. See [Admin API and back-office](./admin-api.md).
- **Suspension** is a tenant status checked by the dashboard routes (`403 tenant_suspended`, except billing) and by the public store resolver (`404`), so a suspended tenant disappears from the storefront without deleting anything.
- Carrier tracking: a catalog of carriers derives `trackingUrl` and validates tracking codes, and each shipment has a timeline of events. The webhook and polling adapters exist behind a port but no carrier credentials can be stored yet, so tracking is **manual**.

## Encryption

- Tenants' gateway secret keys use **envelope encryption**: a random 32-byte data key per secret encrypts the value with AES-256-GCM; a key-encryption key (KEK) wraps the data key. The AAD `tenantId:purpose` is bound to both layers, so a ciphertext copied to another tenant or field fails to decrypt.
- The KEK is a port with a single adapter: it reads `MASTER_KEY` (required in every environment, production included). A KMS-backed key provider is not implemented; the port allows adding one later.
- `MASTER_KEY` lives in the api's process environment, so whoever can read both that environment and the database can decrypt every tenant's secrets. Protect the host and its `.env`, and keep a backup of `MASTER_KEY` apart from the database backups: losing it loses every stored gateway key and webhook secret, and changing it without a migration makes them unreadable. It also signs design preview tokens.
- Never stored in clear: webhook passwords, Evolution channel secrets and order tokens are hashes.

## Trust boundaries

```mermaid
flowchart LR
  subgraph untrusted["Untrusted"]
    br["Browsers, buyers"]
    wh["Provider webhooks"]
    cat["Catalog text written by tenants<br/>(returned to LLMs: treated as data)"]
    url["Reference URLs for AI design (SSRF)"]
    aic["AI clients and their models<br/>(steerable by buyer text; bearer token only)"]
  end
  subgraph edge["Edge"]
    vx["Vercel edge<br/>(frontends, tenant domains)"]
    tls["Caddy (VPS edge):<br/>TLS (Let's Encrypt), host routing,<br/>blocks /metrics, real client IP"]
  end
  subgraph app["VPS (compose network)"]
    svc["api, mcp"]
  end
  subgraph data["Data"]
    pg[("Postgres: RLS, platform_app")]
    kek["Key: MASTER_KEY<br/>(api environment)"]
  end
  br --> tls
  br --> vx
  vx -->|"server-side + trusted headers"| tls
  wh --> tls
  aic -->|"/mcp, OAuth bearer"| tls
  tls --> svc
  svc --> pg
  svc --> kek
  svc -->|"https only, public IPs only, per-hop validation"| url
```

| Boundary | Control |
| --- | --- |
| Internet to edge | The api and the public MCP are **directly reachable** (DNS-only records, ports 80/443 open) and present public Let's Encrypt certificates; nothing in front absorbs floods, so per-IP limits in the api are the throttle. Putting the Cloudflare proxy in front (WAF, DDoS absorption, hidden origin IP, firewall limited to Cloudflare's ranges) is an optional later hardening step. `/metrics` is not routed publicly; request body cap. The frontends (and the documentation site they serve) are served by Vercel, which also issues the certificates of tenant domains. |
| Edge to api | The client IP is the TCP peer seen by Caddy, which ignores any client-supplied `X-Forwarded-For`, `X-Real-IP` or `Forwarded` and hands the api one `X-Forwarded-For` value (`TRUST_PROXY_HOPS=1`; with the optional Cloudflare proxy the address comes from Cloudflare, trusted only from its ranges, and the hop count is `2`); per-IP rate limits on `/v1/public/*` and a 600 per minute ceiling on `/mcp`. `/mcp` and its OAuth metadata are routed unmodified with the original `Host`. |
| Storefront server (Vercel) to api | A secret shared with the api (`X-Frontend-Token`) lets the storefront's server name the buyer's address (`X-Client-Ip`) on `/v1/public/*`; without the secret both headers are ignored. Calls without a buyer address share a separate generous bucket. |
| Api to Vercel | A team-scoped Vercel token adds, verifies and removes tenant domains on the storefront project; never logged or returned. |
| AI client to api (`/mcp`) | OAuth bearer token verified through Clerk with audience equal to the MCP URL; opt-in per company plus a global kill switch; role and company read from the database on every call; allow-listed tools that cannot move money or change access; buyer text labelled untrusted; every change audited as actor `mcp`. |
| Browser to api | Per-store CORS on `/v1/public/*`, no credentials; Bearer and `x-tenant-id` on tenant routes. |
| Provider webhooks | Clerk and Stripe: signature. Pagar.me: Basic auth per store and a re-read of the order with the tenant key. Evolution: per-channel Bearer secret (hashed). |
| LLM and tenant text | Tools bound to one tenant, store and contact; themes are structured data validated by a strict schema; reference URLs go through an SSRF-hardened reader. |
| App to database | Runtime role without `BYPASSRLS`; migrations use a different role. |

## Decisions

| Decision | Why |
| --- | --- |
| Bring your own payment keys; the platform never touches sales money | No custody or split settlement; tenants keep their merchant account. |
| Platform fee as a second line on the Stripe renewal invoice | One charge per cycle, no second billing system. |
| PostgreSQL row-level security for multi-tenancy | Isolation enforced by the database, fail-closed. |
| Hexagonal architecture per module | External services are swappable and testable against fakes. |
| Separate Next.js dashboard and storefront, NestJS API | Different audiences, caching and security headers; the storefront serves many hosts. |
| The public documentation site lives in the storefront repository and is served by the storefront deployment | One frontend fewer to deploy, certify and monitor, and the docs share the platform domain instead of a `docs.` host. Cost: documentation changes deploy with the storefront, and the platform domain's root paths (landing page, `/docs`, `/manual`, `/reference`, `/openapi`) are kept out of the stores' slug space by the API's reserved slugs (`docs`, `manual`, `reference` and `openapi` are reserved). The internal pages are not published: they are Markdown in `docs-internal/`. |
| Separate, public, read-only MCP server with no database | Small blast radius; AI tools that build storefronts only get the public contract. |
| Authenticated MCP **inside the API**, next to the public one | The tools must call the dashboard's own use cases (validation, plan limits, buyer e-mails, RLS scopes, audit) in the same transactions; a separate service would duplicate permissions. |
| OAuth through Clerk instead of API keys | Short-lived tokens bound to one audience, tied to a signed-in user whose **current** role applies on each call; no long-lived secret pasted into a config file. |
| Per-company opt-in (default off, owner only) plus a global switch | Giving an AI client access to buyers' personal data and write tools is the owner's decision; the global switch is the emergency stop. |
| No money-moving or access-changing tools | A steered model cannot refund, bill, change the team, domains or credentials; its worst case is the shop's own data, audited under the user's name. |
| Untrusted-text labelling for buyer-written text | Prompt injection is the realistic attack: outputs say `untrusted: true`, control characters are stripped, and destructive tools ask the client to confirm. The label is not the safety net; the tool list and the audit trail are. |
| Platform admin is a Clerk role (`publicMetadata.role = "admin"`), not an allowlist in the API's environment | Granting and revoking happens in the identity provider with no redeploy (effective within the 30 s cache), and the API never trusts the token's claims or `unsafeMetadata`. Cost: the API depends on Clerk's Backend API for every admin call (fails closed with `503`), and anyone who can edit users in the Clerk Dashboard can create admins. |
| Test mode derived from the key and snapshotted on the order | Tenants only use production, so they need a safe way to rehearse. The key's `sk_test_` prefix (the exact rule that routes to the Pagar.me sandbox) sets a non-secret `mode` when the key is saved; the order copies it as `is_test` at creation. No extra setting to forget and no second environment. Costs: a heuristic (a sandbox key without the prefix would count as live), history is never rewritten when keys change, manual orders (staff, order requests, stores without credentials) are **operator-asserted live**, and the fee base, revenue figures and admin GMV exclude test orders. |
| Structured, validated themes instead of AI-generated HTML or CSS | A model can never inject markup or scripts into a shared storefront. |
| Frontends (storefront and dashboard) on Vercel, API and public MCP on a VPS | Stateless Next apps get a managed CDN, previews, instant rollback and the certificates of thousands of tenant hostnames; the api needs long-lived processes (AI worker, webhooks), a São Paulo location next to Postgres and a fixed origin address for the DNS records. Cost: two operations models, a Vercel bill, a 4.5 MB request-body limit on Vercel functions, independently deployed frontends that must stay compatible with the api. |
| API edge: DNS-only records and Let's Encrypt first, Cloudflare proxy optional later | The simplest start: `api.` and `mcp.` point straight at the VPS, Caddy issues and renews public certificates, and per-IP limits see the real client with no trusted-proxy handling. Cost: the origin IP is public, there is no free WAF or DDoS absorption in front, and Let's Encrypt rate limits apply. Turning the proxy on later is a documented switch with its own constraints (a 125 s proxy timeout, WAF rules for webhook senders). |
| Custom domains through Vercel's domains API (replaces Cloudflare for SaaS and Caddy on-demand TLS) | Vercel already terminates TLS for the storefront: attaching a hostname gives routing, certificates and renewal. The API returns the DNS records to tenants (`dnsInstructions`). Cost: lock-in to Vercel's domains API, a paid plan, API rate limits (additions and verifications per hour), and a one-time reset of existing domains to `pending`. |
| LLM through the Vercel AI Gateway by default (OpenAI-compatible endpoint) | One key and one bill for several model providers, with a budget on the Gateway key; `LLM_API_URL` points at any other OpenAI-compatible provider. Model ids are `provider/model` on the Gateway. |
| Postgres-backed AI job queue, Redis rate limits (Upstash as the managed option) (*hardening*) | Durable turns without a broker, shared limits across replicas. |
| Multi-provider SMTP failover | An outage of one provider costs one timeout; every provider must authorize `EMAIL_FROM`. |
| Separate repositories, no monorepo | Independent release cadence; cross-repo contracts (env vars, ports, health paths) are kept in sync. |
