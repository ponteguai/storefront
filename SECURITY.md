# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report them privately to the maintainers of the Ponteguai platform (the security contact of your organization or
`security@ponteguai.example`, replace with the real address) including:

- what you found and where (URL, host, route, component);
- steps to reproduce, or a proof of concept;
- the impact you expect (for example: reading another store's data, running script in a store page).

You will get an acknowledgement within **3 business days** and a first assessment within **10 business days**. Fixes for
confirmed issues are released as soon as they are verified; we will credit you if you wish.

## Supported versions

Only the latest release on `main` receives security fixes. This project is private and not published as a package.

## Scope and design notes

This is the public, anonymous storefront of a multi-tenant platform. The parts that matter most for security:

- **Tenant isolation by host.** `src/proxy.ts` maps the `Host` header to one store; unknown, suspended and malformed
  hosts are a 404. Internal `/s/...` URLs are never reachable from outside.
- **Untrusted content.** Store names, descriptions, product text and design-theme strings are tenant input. They are
  rendered as text, never as HTML; JSON-LD is escaped; colors and font stacks are validated before they reach CSS.
- **Order tokens are bearer secrets.** Order pages send `Referrer-Policy: no-referrer`, `noindex` and `no-store`, and
  load no third-party scripts. Tokens must never be logged or sent to analytics.
- **Buyer actions go from the browser to the API** (rate limits are per client IP). The server never proxies quotes,
  checkouts or order lookups.
- **Clickjacking.** Pages deny framing (`X-Frame-Options: DENY` and CSP `frame-ancestors 'none'`). Only responses to
  `?preview=<token>` requests can be embedded, and only by `DASHBOARD_ORIGINS`.
- **Headers.** HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and a CSP that limits `connect-src` to this
  origin, the API origin and, when error monitoring is on, the Sentry ingest origin (see `src/lib/security/`).
- **Error monitoring is scrubbed.** Sentry events carry no cookies, headers other than a short allowlist, bodies, query
  strings, user data or session replay, and order tokens are masked in URLs (see `src/lib/observability/`).

Out of scope: vulnerabilities in the platform API or the dashboard (report them to those projects), and findings that
need a compromised browser or a malicious store owner acting inside their own store's documented capabilities.

## Handling secrets

No secret belongs in this repository. Runtime configuration is environment variables only (`.env.example` lists them,
none is secret). Do not commit `.env*` files; `.gitignore` and `.dockerignore` exclude them.
