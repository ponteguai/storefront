# Admin API and back-office

*The platform-staff API (every `/v1/admin/*` operation) - access control, tenant suspension, stuck refund resolution, AI jobs, domains and fee periods - and what it deliberately cannot do.*

> **Internal.** This is for the platform team, not for tenants or storefront developers. Every `/v1/admin/*` operation is tagged `Admin` and `platform_admin` in [`content/openapi/dashboard.json`](../content/openapi/dashboard.json).

## Access control

- **Who is a platform admin is a Clerk role, not configuration.** A user is an admin if and only if their Clerk `publicMetadata.role` is exactly the string `"admin"` (strict equality: `"Admin"`, `["admin"]`, `{ "name": "admin" }`, numbers and other roles are not admins). `unsafeMetadata` is **never** trusted (the user can edit it from the browser), and neither are the session token's claims or any request header. The former `PLATFORM_ADMIN_USER_IDS` allowlist no longer exists: the API only logs one warning at boot if it is still set, and ignores it.
- **How the API checks.** After the normal Clerk session verification gives the user id, the API reads that user through Clerk's Backend API (`users.getUser`, authenticated with the platform's `CLERK_SECRET_KEY`; the base URL can be changed with `CLERK_API_URL`, used by tests). The answer is **cached per user for 30 seconds**, positive and negative, so granting or revoking the role takes effect within 30 seconds, with no deploy and no restart.
- **Fails closed.** If Clerk cannot be asked (an HTTP error, `429` or a lookup slower than 3 seconds) the request is denied with **`503 service_unavailable`** and nothing is cached. It is not a `404`: the caller is already a verified user and a transient outage should not look like "you are not an admin".
- The admin API is always mounted. Per request: no or invalid session token is `401`; a signed-in user who is **not** an admin gets **`404`**, as if the route did not exist; an admin that sends **`x-tenant-id`** gets `400` (the header is checked **after** the role, so it tells non-admins nothing). Admin routes take the bearer token and no tenant header: admin access is deliberately separate from being a member of a tenant.
- **No impersonation, by design.** Staff cannot act as a tenant member, and the admin API cannot read a tenant's **customers or orders**. It sees aggregates, tenant metadata, fee periods, domains, jobs and audit entries.
- Rate limit: 120 requests per minute per IP, and it **fails closed** when its counter store is down.
- Reading a specific tenant (`GET /v1/admin/tenants/{tenantId}`) is itself audited in that tenant's trail as `admin.tenant.viewed`. **Every write** is audited with actor type `platform_admin`, visible to the tenant's owners and admins in their [Audit log](./audit-log.md).

```bash
curl https://api.example.com/v1/admin/overview \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN"
```

**Adding or removing an admin.** In the Clerk Dashboard open **Users**, pick the person and edit **Public metadata**: `{ "role": "admin" }` to grant it, remove it to revoke (**never** "Unsafe metadata"). Anyone who can edit users in the Clerk Dashboard can create admins, so keep the Dashboard seats few, and use a Clerk application dedicated to Ponteguai: an instance shared with another product would share the `role` too. The source of truth for this model is the API README (sections "Platform admin" and "Authentication and authorization"). Not verified: the infra runbook (`ponteguai-infra/docs/operations.md`, 5.10) still describes the old allowlist and its rotation steps and needs to be rewritten for the Clerk role.

## Operations

| Operation | Endpoint | Purpose |
| --- | --- | --- |
| `adminOverview` | `GET /v1/admin/overview` | Tenants by status and plan, MRR estimate, GMV of the last 30 days (live orders, net of refunds; test orders excluded), fees, orders (live, plus `testLast7d`), dead and failed AI jobs, pending or failed domains, overdue fee periods |
| `adminListTenants` | `GET /v1/admin/tenants` | Search tenants (`q`, `status`, `plan`, `limit`, `offset`) |
| `adminGetTenant` | `GET /v1/admin/tenants/{tenantId}` | One tenant with status, suspension reason, stores (each with `paymentsMode` and `testOrders`), the total `testOrders` and recent audit entries. **Audited** |
| `adminSuspendTenant` | `POST /v1/admin/tenants/{tenantId}/suspend` | Suspend a tenant with a reason |
| `adminUnsuspendTenant` | `POST /v1/admin/tenants/{tenantId}/unsuspend` | Reactivate with a reason |
| `adminListAuditLogs` | `GET /v1/admin/audit-logs` | Cross-tenant audit trail (all actor types, including `mcp`: changes made by AI clients through the [authenticated MCP server](../content/docs/mcp/authenticated.mdx)); adds `tenantId` and filters by it |
| `adminListAiJobs` | `GET /v1/admin/ai-jobs` | AI jobs by `status` (`dead` or `failed`) |
| `adminRetryAiJob` | `POST /v1/admin/ai-jobs/{jobId}/retry` | Put a dead or failed job back in the queue |
| `adminListDomains` | `GET /v1/admin/domains` | Custom domains that are pending or failed |
| `adminListFeePeriods` | `GET /v1/admin/billing/fee-periods` | Revenue-fee periods and their status: `invoiced`, `paid`, `waived`, `overdue` |
| `adminListRefunds` | `GET /v1/admin/refunds` | Refunds by `status` (default `pending`, oldest first, with `X-Total-Count`) |
| `adminResolveRefund` | `POST /v1/admin/refunds/{refundId}/resolve` | Close a stuck pending refund |

Lists answer a plain array with `X-Total-Count`. The dashboard has matching `/admin` screens (overview, companies, audit, AI jobs, pending refunds, domains, billing); a user who is not a platform admin gets a plain 404 page there.

**Subscription plans.** The API README ("Platform admin") also lists plan-management operations under the `Admin` tag (list and read plans, create, edit, new price, archive and unarchive; every write audited as `admin.billing.plan.*`). Not verified against this repository: they are **not** in `content/openapi/dashboard.json` yet (the copy has 88 operations and the API's own `openapi/dashboard.json` has more), so run `pnpm docs:sync-specs` to refresh it. The same copy still names `PLATFORM_ADMIN_USER_IDS` in its descriptions; the API's own spec no longer does, so the refresh also fixes that.

## Suspending a tenant

```bash
curl -X POST https://api.example.com/v1/admin/tenants/$TENANT_ID/suspend \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "content-type: application/json" \
  -d '{"reason":"Chargeback abuse under review: write to billing@example.com"}'
```

- `reason` is **required** (3 to 500 characters), and `unsuspend` takes one too. Suspending a suspended tenant, or reactivating an active one, is `409`.
- **Write the reason as a message to the customer.** It is shown verbatim to the tenant's members (one line, scrubbed of control characters, cut at 300 characters) in the dashboard and in `error.details.reason`.
- Effects while suspended:
  - every dashboard API route answers `403 tenant_suspended` with `details.reason` and `details.suspendedAt`, **except** `GET /v1/billing`, so the owner can still see the subscription;
  - the tenant's stores, order pages and custom domains answer `404` (the storefront shows the usual "not found" page, with no hint of the reason);
  - checkout is blocked, AI jobs wait in the queue, buyer e-mails are skipped;
  - **the Stripe subscription is not changed**: pausing billing is a separate commercial decision.
- It is reversible. Nothing is deleted, the queued AI jobs resume, and the storefront returns within about a minute. Both changes are audited (`tenant.suspended`, `tenant.unsuspended`) in the tenant's trail, with the reason.
- The tenant sees the dashboard screen "A conta ... está suspensa" and has to contact support: the support contact is a placeholder in the product today.

## Resolving a stuck refund

> **This tool does not look at the payment gateway.** `adminResolveRefund` **reads nothing from Pagar.me**. It only records the outcome you state. Check the charge in the tenant's Pagar.me dashboard **by hand first**: resolving as `succeeded` when the money did not return marks the buyer as refunded and e-mails them.

A Pix refund stays `pending` (its amount reserved) until Pagar.me sends `charge.refunded` or `charge.partial_canceled`. When that event never arrives, further refunds on the order stay blocked. First rule out a webhook problem (events enabled, Basic auth correct); the webhook reconciles the refund by itself once it is delivered.

1. List candidates: `GET /v1/admin/refunds?status=pending`. An item is `resolvable` **15 minutes** after it was created.
2. Open the charge in the tenant's Pagar.me dashboard and decide: the money returned (`succeeded`) or it did not and will not (`failed`).
3. Resolve it with a note that says what you checked:

```bash
curl -X POST https://api.example.com/v1/admin/refunds/$REFUND_ID/resolve \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "content-type: application/json" \
  -d '{"outcome":"succeeded","note":"Confirmed in the Pagar.me dashboard on 2026-03-14"}'
```

- `outcome` is `succeeded` or `failed`; `note` is required (3 to 300 characters).
- Only a `pending` refund **older than 15 minutes** moves, and only once. A finished refund is never rewritten: the same outcome again is an idempotent replay (`Idempotent-Replayed: true`), the opposite outcome is `409`, a refund that is too young or would exceed the order total is `422`.
- `succeeded` updates the order's `refundedCents` and the payment status in one transaction under the order lock, and e-mails the buyer once. `failed` frees the reserved amount.
- It is audited as `admin.refund.resolved` (actor `platform_admin`) in the tenant's trail.
- If the gateway later reports money for a refund you closed as `failed`, the reconciler records it as an `external` refund: the gateway's truth wins and nothing terminal is rewritten.
- Afterwards confirm with the tenant side (`GET /v1/orders/{orderId}/refunds`) and tell the tenant what was decided.

## Test mode in the back-office

Stores whose Pagar.me key is a sandbox key place **test orders** ([Dashboard API: Test mode](./dashboard-api.md#test-mode)). The admin figures count **live orders only**: the overview GMV and order counts and the per-tenant GMV by month exclude them; test orders appear apart.

- `adminOverview` has `orders.testLast7d` (test orders of the last seven days).
- `adminGetTenant` has `testOrders` for the tenant and, for each store, `paymentsMode` (`test`, `live` or `none`) and `testOrders`. This is the place to answer "which of this tenant's orders count toward the fee?": the live ones; the test ones never do.
- A store that shows `paymentsMode: live` while the tenant says it uses a sandbox key may hold credentials saved before migration `0024` that the one-off `credentials:backfill-mode` job has not processed yet, or a key that does not start with `sk_test_` (anything else is live).
- Orders created by staff, from order requests or in stores without credentials are always live (operator-asserted), whatever the store's mode.

## What it does not cover

- Stripe **webhook failures** are not listed anywhere in the admin API.
- Fee periods have no `failed` status: a period is `invoiced`, `paid`, `waived` or `overdue`.
- No tenant data beyond the list above: not customers, not orders, not conversations.
- Audit **retention** is an operator job (`audit:purge`), not an admin endpoint: see [Audit log](./audit-log.md#retention).

See also: [Dashboard API](./dashboard-api.md#suspended-tenants) and the [architecture](./architecture.md).
