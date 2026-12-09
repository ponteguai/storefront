# Internal documentation

*Markdown notes for the platform team. They are kept in the repository and read on GitHub; they are intentionally **not** part of the published documentation site.*

The site built from `content/` is public. These pages describe parts of the platform that are not a public contract, so they are plain Markdown here and are never rendered or indexed by the site.

| File | What it is | Who reads it |
| --- | --- | --- |
| [dashboard-api.md](./dashboard-api.md) | The internal dashboard API: Clerk session token plus `x-tenant-id`, roles and permissions, conventions, error codes, refunds, test mode, carriers, custom domains, uploads and AI access. | Developers of the dashboard and of the API |
| [admin-api.md](./admin-api.md) | The platform-staff admin API under `/v1/admin/*`: access control (a Clerk user with `publicMetadata.role` `"admin"`), tenant suspension, stuck-refund resolution, AI jobs, domains and fee periods, and what it cannot do. | Platform staff and the people who operate the back-office |
| [audit-log.md](./audit-log.md) | The append-only audit log: entry shape, field-level changes, redaction, filters, CSV export, permissions and retention. | Developers, platform staff and whoever answers audit or privacy questions |
| [architecture.md](./architecture.md) | Context, containers, the checkout and refund flows, multi-tenancy, encryption, trust boundaries and the main decisions. | Developers and operators |

- The machine-readable contract of the dashboard and admin APIs is [`content/openapi/dashboard.json`](../content/openapi/dashboard.json); the public API's is [`content/openapi/public.json`](../content/openapi/public.json).
- `ponteguai-infra/docs/architecture.md` (sibling repository) is the source of truth for the architecture and the ADRs. `architecture.md` here is a condensed adaptation and must not override it.
- What tenants and storefront developers may rely on is documented in `content/docs/` (developer guides, English) and `content/manual/` (user manual for store owners, Portuguese).
