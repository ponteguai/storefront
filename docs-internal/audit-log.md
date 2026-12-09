# Audit log

*The append-only audit trail - what is recorded, the entry shape and field-level changes, redaction, filters, CSV export, permissions and retention.*

Every state change in the platform is appended to an **audit log**: who did what, when, to which entity, and which fields changed. Tenant owners and admins read their own trail (the dashboard screen "Atividade", documented for store owners in the Manual do lojista, [`atividade`](../content/manual/atividade.mdx)); platform staff read the cross-tenant trail through the [Admin API](./admin-api.md).

## Reading it

| Operation | Endpoint | Permission |
| --- | --- | --- |
| `listAuditLogs` | `GET /v1/audit-logs` | `audit:read` (owner, admin) |
| `exportAuditLogs` | `GET /v1/audit-logs/export` | `audit:read` |
| `adminListAuditLogs` | `GET /v1/admin/audit-logs` | `platform_admin` |

Filters (all optional, combined with AND): `actor` (a user id), `actorType` (`user`, `platform_admin`, `system`, `webhook`, `mcp`), `action` (a **prefix**, for example `order.refund`), `entityType`, `entityId`, `storeId`, `from`, `to`, `limit` (1 to 200) and `offset`. The admin variant adds `tenantId`. Results are **newest first** and carry `X-Total-Count`.

```bash
curl "https://api.example.com/v1/audit-logs?action=order.refund&entityId=$ORDER_ID&limit=50" \
  -H "Authorization: Bearer $CLERK_SESSION_TOKEN" \
  -H "x-tenant-id: $TENANT_ID"
```

## Entry shape

```json schema=dashboard:AuditLog
{
  "id": "7c1f2f2e-5a14-4a53-8a77-0d5c6b1b9a31",
  "storeId": "3d7b3d70-1a5e-47f4-9bd9-2f4c9b6a7e10",
  "occurredAt": "2026-03-14T15:04:06.000Z",
  "actorType": "user",
  "actorId": "user_2abc",
  "actorLabel": "Maria S.",
  "action": "order.refund.requested",
  "entityType": "order",
  "entityId": "5b9c3a42-7a3e-4f4d-8c61-2d6f1b7e9a20",
  "summary": "Refund of R$ 30,00 requested",
  "changes": {
    "refundedCents": { "before": 0, "after": 3000 }
  },
  "requestId": "req_0f3a9c1d",
  "ip": "203.0.113.10",
  "userAgent": "Mozilla/5.0"
}
```

- `actorType`: `user` (a team member), `platform_admin` (platform staff), `system` (a job), `webhook` (a provider callback such as Pagar.me) or `mcp` (an AI client acting for a signed-in user through the [authenticated MCP server](../content/docs/mcp/authenticated.mdx): `actorId` is the Clerk user id and `actorLabel` reads `<masked e-mail> via <client id>`; the summary ends with the tool, for example `[MCP tool: update_product]`).
- `actorLabel` is a name or a masked e-mail; `requestId`, `ip` and `userAgent` help trace the request.
- `action` is a dotted name such as `order.refund.succeeded`, `shipment.event_added`, `tenant.suspended`, `tenant.ai_access_changed` (the owner switching AI access), `admin.refund.resolved`, `audit.exported`. Filtering by prefix selects a family.

## What is recorded

- **Same transaction.** An entry is written in the same transaction as the change it describes, so there is never a change without an entry or an entry for a change that rolled back.
- **Covered**: tenant, store, product and customer changes; order status changes, manual payments and share links; shipments and shipment events (also carrier webhooks); refunds (`requested`, `succeeded`, `failed`); payment credentials saved (the provider and the key's `mode`, `test` or `live`, as `mode: { before, after }`; never the key); members, invitations and roles; domains; billing; agents, channels, conversations and order requests; exports of the log itself; and every platform-admin write. A drift test maps every write route to an action, so a new write route without an action fails the build.
- **Not covered**: there is no product delete and no credential removal, so those actions do not exist. Message bodies are never recorded.

## Field-level changes and redaction

`changes` is an object `{ field: { before, after, truncated? } }`:

- an **update** carries only the fields that changed; a **create** carries `after`; a **delete** carries `before`;
- strings are scrubbed of control characters and cut at 200 characters (`truncated: true`); long free-text fields keep no text at all;
- **personal fields are named, not stored**: store contact e-mail and phone, order address and notes, shipment contact and notes, customer name, phone and e-mail appear only by name in `redactedFields`;
- keys that look like secrets are dropped, and credential events record the provider and the non-secret `mode` (`test` or `live`) and nothing else.

## Append-only

The runtime database role **cannot `UPDATE` or `DELETE`** audit rows, and a trigger blocks it for **every** role. Neither tenants nor platform staff have an endpoint to edit or remove an entry. The only exit is the retention job below.

## CSV export

`GET /v1/audit-logs/export` takes the same filters and returns a CSV (`text/csv`).

- At most **10,000 rows**. When more rows match, the response carries `X-Export-Truncated` and the dashboard shows "Exportação incompleta": narrow the filters (for example by date) and export in parts.
- Cells are protected against **formula injection** (a value starting with `=`, `+`, `-` or `@` is neutralised), so the file is safe to open in a spreadsheet.
- The export is itself audited (`audit.exported`).
- The file contains staff names or masked e-mails, IP addresses and user agents: treat it as personal data.

## Retention

Entries never expire by themselves. Retention is an **operator job**, `pnpm audit:purge` (a dry run unless `--apply`), which deletes entries older than `AUDIT_RETENTION_DAYS` (default 730; allowed range 30 to 3650) or `--older-than-days=N`. It needs the **owner** database role: the runtime role cannot delete.

- Pick the period with legal counsel: long enough for disputes and fraud investigations, short enough for data minimisation.
- Backups keep purged entries until the backups expire.
- Audit entries are personal data (staff identifiers, IPs). They are **not erasable per data subject**, by design: that is what append-only means. Document it in the privacy policy.
- The runbook (infra repository, `operations.md`, audit log retention) schedules it monthly with the `maintenance` compose profile.

See also: [Dashboard API](./dashboard-api.md) and [Security](../content/docs/security.mdx).
