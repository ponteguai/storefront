# Dashboard API

*Internal note on the authenticated dashboard API - Clerk bearer token, tenant header, roles and permissions, conventions.*

> **Internal.** The dashboard API powers the platform's own dashboard and is meant for the team. It is **not** a public contract and can change with the dashboard. Storefront developers need only the [public API](../content/docs/public-api/overview.mdx).

The full operation list, request and response shapes are in [`content/openapi/dashboard.json`](../content/openapi/dashboard.json) (a copy of the API's `openapi/dashboard.json`, refreshed with `pnpm docs:sync-specs`). The API serves the same document itself (API README, "OpenAPI of the dashboard API"); that route is on outside production and **off in production** unless `ENABLE_ADMIN_OPENAPI=true`.

## Authentication

Every call needs a Clerk session token:

```http
Authorization: Bearer <Clerk session token>
x-tenant-id: <tenant uuid>
```

- The API verifies the JWT locally (`CLERK_JWT_KEY`) and checks the `azp` claim against the authorized parties.
- Routes that work inside a tenant also need `x-tenant-id`. The caller must be a **member** of that tenant; the role is read from the database **on every request**, so a role change applies immediately.
- Three account-level routes need only the bearer token and no tenant: `GET /v1/me`, `POST /v1/onboarding/tenants` and `POST /v1/invitations/accept`. Every other route needs `x-tenant-id` too, except the platform-staff routes under `/v1/admin/*`, which take the bearer token and **reject** the tenant header (see [Admin API](./admin-api.md#access-control)).
- The dashboard calls the API **server-side** (Server Actions): the Clerk token never reaches the browser.

```bash
curl https://api.example.com/v1/stores \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "x-tenant-id: $TENANT_ID"
```

## Roles and permissions

Each operation declares its permission in `x-required-permission`. Roles map to permissions like this:

| Permission | owner | admin | operator | support |
| --- | :---: | :---: | :---: | :---: |
| `read` | yes | yes | yes | yes |
| `catalog:write` | yes | yes | yes | |
| `customers:write` | yes | yes | yes | |
| `orders:write` | yes | yes | yes | |
| `orders:refund` | yes | yes | | |
| `shipments:write` | yes | yes | yes | yes |
| `conversations:write` | yes | yes | yes | yes |
| `stores:manage` | yes | yes | | |
| `payments:manage` | yes | yes | | |
| `billing:manage` | yes | yes | | |
| `team:manage` | yes | yes | | |
| `channels:manage` | yes | yes | | |
| `audit:read` | yes | yes | | |
| `ai_access:manage` | yes | | | |

A tenant always keeps at least one owner, even under concurrent changes.

The permission `platform_admin` is **not a tenant role** and has no column here: it marks the `/v1/admin/*` operations used by the platform team. Who has it is not configuration but a Clerk user whose `publicMetadata.role` is exactly `"admin"`, read by the API through Clerk's Backend API. See [Admin API and back-office](./admin-api.md#access-control).

## Conventions

- **Versioning**: everything is under `/v1`. Operational URLs stay unversioned: `GET /health`, `/health/live`, `/health/ready`, `/metrics`, `/webhooks/*`, and the authenticated MCP's `/mcp` and `/.well-known/oauth-protected-resource/mcp`.
- **Errors**: `{ "error": { "code", "message", "requestId", "details"? } }` with the same id in the `X-Request-Id` header. See [Error codes](#error-codes). Responses for other tenants' resources are `404`, never `403`.
- **Lists** return a plain array; `X-Total-Count` carries the number of rows that match the filters, ignoring `limit` and `offset`.
- **Money** is an integer in centavos of BRL; timestamps are ISO 8601 UTC.
- **Plan limits** (stores, team members, WhatsApp numbers, AI agents, AI design runs per month) are enforced on creation, invitations and design suggestions; the AI agents' monthly replies are limited too: once used up, the agent hands the conversation to a person.
- **Audit**: every write is appended to the [audit log](./audit-log.md) in the same transaction as the change.

## Error codes

| Code | HTTP | When |
| --- | --- | --- |
| `validation_error` | 400 | Invalid body, query or header. The message names the field |
| `unauthenticated` | 401 | Missing or invalid Clerk token |
| `plan_limit_reached` | 402 | A plan limit (stores, members, WhatsApp numbers, AI agents, monthly AI design runs) was reached |
| `forbidden` | 403 | The role lacks the permission |
| `not_found` | 404 | Unknown resource, or one of another tenant |
| `conflict` | 409 | Duplicate, or an idempotency key reused with other data |
| `business_rule_violation` | 422 | The state does not allow it (unpaid order, over-refund, time too far in the future...) |
| `refund_not_supported` | 422 | The payment cannot be refunded through the gateway (boleto, or an order paid outside the gateway). Record a manual refund instead |
| `tenant_suspended` | 403 | The tenant was suspended by the platform. Every route except `GET /v1/billing` answers it, with `details` |
| `rate_limited` | 429 | Rate limit, with `Retry-After` |
| `gateway_error` | 502 | The payment provider rejected or did not answer. Nothing was changed |
| `service_unavailable`, `key_service_unavailable` | 503 | A dependency is down |
| `http_error`, `internal_error` | other | Anything else |

The optional `error.details` object carries structured data. For `tenant_suspended` it holds the reason and when it happened, which the dashboard shows to the tenant's members:

```json schema=dashboard:Error
{
  "error": {
    "code": "tenant_suspended",
    "message": "This account is suspended by the platform",
    "requestId": "req_0f3a9c1d",
    "details": { "reason": "Chargeback abuse under review", "suspendedAt": "2026-03-14T15:04:05.000Z" }
  }
}
```

Treat `details.reason` as plain text (never HTML): it is written by a platform admin.

## Refunds

Operations `createRefund` (`orders:refund`: owner and admin) and `listOrderRefunds` (`read`). A refund returns money through the **tenant's own Pagar.me account** with the store's key.

```bash
curl -X POST https://api.example.com/v1/orders/$ORDER_ID/refunds \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "x-tenant-id: $TENANT_ID" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "content-type: application/json" \
  -d '{"amountCents":3000,"reason":"customer_request","note":"Returned one mug"}'
```

- **`Idempotency-Key` is required** (8 to 128 characters). The same key returns the same refund (`Idempotent-Replayed: true`, no second gateway call); the same key with another amount or reason is `409`.
- `reason` is one of `customer_request`, `duplicate`, `fraud`, `out_of_stock`, `other`. Omit `amountCents` to refund everything still refundable; several partial refunds are fine up to the order total. `note` is internal (never shown to the buyer).
- `manual: true` **records** a refund the tenant already made elsewhere: no gateway call, source `manual`. Use it when the API answers `422 refund_not_supported`.
- Only paid orders can be refunded, also a cancelled order that was paid later. Over-refunding, an unpaid order and missing Pagar.me credentials are `422 business_rule_violation`; a rejected or unreachable gateway is `502 gateway_error` and nothing is refunded.

```json schema=dashboard:Refund
{
  "id": "0d7e2f64-3f0b-4b52-9d4b-0c7a8d9e1a10",
  "orderId": "5b9c3a42-7a3e-4f4d-8c61-2d6f1b7e9a20",
  "amountCents": 3000,
  "reason": "customer_request",
  "note": "Returned one mug",
  "status": "succeeded",
  "source": "gateway",
  "chargeRef": "ch_abc123",
  "gatewayRef": null,
  "failureCode": null,
  "failureMessage": null,
  "requestedBy": "9a4c2d10-6b1e-4a3f-8d52-7e0b1c3d4f55",
  "createdAt": "2026-03-14T15:04:05.000Z",
  "updatedAt": "2026-03-14T15:04:06.000Z"
}
```

| Field | Values |
| --- | --- |
| `status` | `pending` (amount reserved, waiting for the gateway), `succeeded`, `failed` |
| `source` | `gateway` (through the API), `manual` (recorded, no gateway call), `external` (done in the Pagar.me dashboard and reconciled by webhook) |

How it behaves:

- **Cards** answer synchronously. **Pix** may stay `pending` until the `charge.refunded` or `charge.partial_canceled` webhook arrives; the amount stays reserved meanwhile and counts against what can still be refunded. Both events must be enabled on the tenant's webhook.
- The order row is locked while the refund is validated, so two requests can never refund more than was paid. The gateway is called outside the lock; the outcome and the order and payment update are one transaction.
- Orders get `refundedCents` (never above the total) and the payment becomes `partially_refunded` or `refunded`. The buyer's public order carries the [`refund` summary](../content/docs/public-api/order-tracking.mdx#refunds-and-order-lifecycle).
- The buyer gets one `refund_succeeded` e-mail per completed refund unless the store has `notifyBuyersOnRefund: false` (default `true`); manual refunds send it too.
- **Revenue fee**: the base is the sum of `total - refunded` of the **live** orders paid in the period (test orders are excluded, see [Test mode](#test-mode)), without cancelled or fully refunded orders. A refund made **after** a renewal invoice is **not** clawed back: the fee ledger keeps what was invoiced.
- Every step is audited (`order.refund.requested`, `succeeded`, `failed`). A refund stuck in `pending` is closed by platform staff: see [Admin API](./admin-api.md#resolving-a-stuck-refund).

## Test mode

A store whose Pagar.me key is a **sandbox key** is in test mode: its orders are flagged `isTest`, are not revenue and never enter the platform fee base. Tenants only use production, so this is how they rehearse a purchase. The public side is described in [Concepts](../content/docs/concepts.mdx#test-mode); this is the dashboard side.

- **Credentials.** `saveGatewayCredentials` (`PUT /v1/stores/{storeId}/payment-credentials/{provider}`) derives a non-secret `mode` from the key and stores it next to the encrypted secret: `test` when the trimmed key starts with the lowercase `sk_test_`, `live` for anything else (other letter cases or odd shapes are live). Saving again recomputes it. `mode` is returned by that operation and by `getGatewayCredentialStatus` (`null` while not configured); the key itself never is. The audit entry of a save records `mode: { before, after }` (see [Audit log](./audit-log.md)).
- **Stores.** Every store response has `paymentsMode`: `test`, `live` or `none` (no credentials).
- **Orders.** `isTest` on `listOrders`, order detail and status changes, set **once at creation** from the store's current mode and never rewritten (switching keys does not touch history; refunds follow the order). Orders created by **staff** (`createOrder`, the dashboard or the MCP server), from approved order requests and in stores without credentials are always **live**: manual orders are operator-asserted. A public checkout (and so the WhatsApp agent's order) is a test order when the mode is `test`.
- **Filter.** `GET /v1/orders?test=all|exclude|only`: `all` is the default (nothing disappears), `exclude` hides test orders, `only` lists just them; `X-Total-Count` follows the filter.
- **Figures.** `getDashboardSummary` reports revenue and order counts for **live orders only**, and `orders.testOrders` (all statuses) apart. The revenue-fee base and the admin GMV exclude test orders too (see [Admin API](./admin-api.md#test-mode-in-the-back-office)); a period with only test orders is waived like any zero-revenue period.
- **E-mails.** Buyer e-mails of a test order are still sent, with the subject prefixed `[TESTE] ` and a first line saying it is a test order; the staff alert for a new online test order is marked the same way ([E-mails](../content/docs/emails.mdx)).
- **Existing credentials.** Migration `0024` cannot decrypt secrets, so rows saved before it start as `live` until the operator runs the backfill once (`credentials:backfill-mode`, see the infrastructure runbook).
- **Cache.** The public profile (`testMode`) is cached up to 60 seconds, so a key switch shows on the storefront within a minute.

## Carriers and shipment timeline

`GET /v1/carriers` (`listCarriers`, `read`) returns the catalog the shipment form uses: `code`, `displayName`, `trackingUrlTemplate`, `landingPageUrl`, `codePattern`, `codeExample` and `capabilities`. It includes Correios, Jadlog, Loggi, Total Express, Azul Cargo, Braspress, Rapidão Cometa, Jamef, Mercado Envios, DHL, FedEx, UPS and `outro`.

- Send `carrierCode` (and `trackingCode`) when creating or updating a shipment (`addShipment`, `updateShipment`). The tracking code is **normalized** (spaces removed, upper-cased where the carrier uses capitals) and checked against the carrier's pattern; a mismatch is `400`, and `"force": true` accepts it anyway. A free-text `carrier` and `outro` are never validated.
- `trackingUrl` in the public order is **derived** from the template and the code, never stored. Carriers without a documented deep link have no template and the public `trackingUrl` is `null`.
- Every status change writes a **shipment event**. `listShipmentEvents` (`read`) returns them with `source` (`manual`, `carrier:<code>` or `webhook:<code>`) and `visibleToBuyer`.
- `addShipmentEvent` (`orders:write`) adds a manual note `{ description, location?, occurredAt?, visibleToBuyer? }`. Manual events **never change the shipment status**. `occurredAt` is ISO and cannot be more than 5 minutes in the future (`422`). Only `visibleToBuyer` events (default `true`) reach the public order.
- The `POST /webhooks/carriers/:carrier` receiver and the polling sync exist in the API but are not operational today: there is no operation to store carrier credentials, so **tracking stays manual**.

```bash
curl -X POST https://api.example.com/v1/orders/$ORDER_ID/shipments/$SHIPMENT_ID/events \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "x-tenant-id: $TENANT_ID" \
  -H "content-type: application/json" \
  -d '{"description":"Arrived at the distribution center","location":"Curitiba - PR","visibleToBuyer":true}'
```

## Custom domains

`listDomains`, `addDomain`, `verifyDomain` and `removeDomain` (tag `Domains`, permission to manage the store) work on the storefront's **Vercel project**: the API adds, verifies and removes the hostname there. The full tenant-facing flow, with the `dnsInstructions` the dashboard shows, is in
[Custom domains](../content/docs/storefront/custom-domains.mdx#onboarding-a-custom-domain). What matters for a dashboard client:

- A domain carries `status` (`pending | active | failed`), `statusReason` (null once active), `provider` (`vercel`, or `development` outside production without Vercel configured) and `dnsInstructions` (`{ type: CNAME | A | TXT, host, value, purpose }`). The former `dnsRecords` and `lastError` fields no longer exist.
- `listDomains` does not call Vercel: it returns what the last `addDomain` or `verifyDomain` stored. Refresh with `verifyDomain`, which also triggers the TXT ownership check and re-attaches a hostname Vercel lost.
- `addDomain` is idempotent; `429` with `Retry-After` when Vercel's domain-add limit is reached; `502` when Vercel cannot be reached or the platform's credentials were rejected; `422` when custom domains are not enabled on the deployment (production without the Vercel variables).
- `removeDomain` detaches the hostname from Vercel first and keeps the row (with an error) if that fails.
- The `GET /internal/domains/allowed` route of the former Caddy setup no longer exists.

## Suspended tenants

When platform staff suspend a tenant, every dashboard route except `GET /v1/billing` answers `403 tenant_suspended` with `details.reason` and `details.suspendedAt`. The tenant's stores, order pages and custom domains answer `404`, checkout is blocked, AI jobs wait, buyer e-mails are skipped and the Stripe subscription is **not** changed. It is reversible. See [Admin API](./admin-api.md#suspending-a-tenant).

## Image uploads

Product and logo images are uploaded in two steps, so the file bytes never pass through the API. Operation `createUpload` needs the `catalog:write` permission and `x-tenant-id`.

```bash
curl -X POST https://api.example.com/v1/stores/$STORE_ID/uploads \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "x-tenant-id: $TENANT_ID" \
  -H "content-type: application/json" \
  -d '{"contentType":"image/webp","sizeBytes":183204,"purpose":"product"}'
```

`purpose` is `product`, `logo` or `banner`. The answer is a short-lived ticket:

```json schema=dashboard:UploadTicket
{
  "uploadUrl": "https://storage.example.com/object/upload/sign/ponteguai-public/key?token=abc",
  "method": "PUT",
  "headers": { "content-type": "image/webp", "x-upsert": "false" },
  "publicUrl": "https://storage.example.com/object/public/ponteguai-public/key.webp",
  "expiresAt": "2026-03-14T17:04:05.000Z",
  "maxBytes": 5242880
}
```

1. `PUT` the file to `uploadUrl` with **exactly** the returned `headers`, straight from the browser to the storage.
2. Save `publicUrl` in the product's `imageUrls` (up to 8, the first is the main one) or the store's `logoUrl`.

Rules: JPEG, PNG, WebP and AVIF only (no SVG or GIF); size up to `maxBytes` (default 5 MB). Keys are random and under the caller's tenant prefix, and an image URL that points at the platform's storage must be one this tenant uploaded and that exists, otherwise saving the product or the store answers `400`.
Tickets are rate limited per store (`429` with `Retry-After`); `503` means no storage is configured. There is no per-plan storage quota yet. Images that were uploaded but never saved are removed by an operator-run job (`pnpm storage:sweep`, dry run by default), not automatically.

## AI access

Whether AI clients may act for a company is a per-company switch (`tenants.ai_access_enabled`, default off) behind two operations, both needing `ai_access:manage` (**owner only**: not even admins) and `x-tenant-id` (the `{tenantId}` in the path must be that tenant, `404` otherwise):

| Operation | Endpoint | Notes |
| --- | --- | --- |
| `getAiAccess` | `GET /v1/tenants/{tenantId}/ai-access` | `{ enabled, updatedAt, mcp: { available, url } }`. `mcp.url` is the address AI clients connect to; it is `null` (and `available` is `false`) while the platform has the MCP server off (`MCP_ENABLED`). |
| `setAiAccess` | `PATCH /v1/tenants/{tenantId}/ai-access` | Body `{ "enabled": boolean }`. Applies on the next tool call of every connected client. Audited as `tenant.ai_access_changed` with before and after. |

The MCP endpoint itself (`/mcp` and `/.well-known/oauth-protected-resource/mcp`) is **outside** `/v1` and outside this API's OpenAPI document on purpose: its documentation is [Authenticated MCP](../content/docs/mcp/authenticated.mdx). Changes made through it are audited with actor type `mcp` (see the [Audit log](./audit-log.md)).

## Where things live

| Area | Reference |
| --- | --- |
| Stores, domains, themes, uploads | tags `Stores`, `Domains`, `Design`, `Uploads` |
| Publishing products in a store, order share links | tag `Storefront` |
| Catalog and customers | tags `Catalog`, `Customers` |
| Orders, shipments, carriers, payments, refunds | tags `Orders`, `Payments` |
| Home screen counters | tag `Dashboard` |
| WhatsApp agents and conversations | tag `WhatsApp` |
| Billing (Stripe subscription and fee) | tag `Billing` |
| Team and account | tags `Team`, `Account` (`Account` includes the owner-only [AI access](#ai-access) switch) |
| Audit log and CSV export (tenant side) | tag `Audit`, see [Audit log](./audit-log.md) |
| Platform back-office (staff only) | tag `Admin`, see [Admin API](./admin-api.md) |

For how the pieces fit together see the [architecture](./architecture.md).
