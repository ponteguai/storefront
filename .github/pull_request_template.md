## What and why

<!-- What changes, and the reason. Link the issue or ticket. -->

## Type of change

- [ ] Fix
- [ ] Feature
- [ ] Refactor / chore
- [ ] Docs
- [ ] Security

## Checklist

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage` and `pnpm build` pass locally
- [ ] New behavior has tests (and the coverage thresholds still hold)
- [ ] `CHANGELOG.md` and the `package.json` version updated for user-visible changes (`node scripts/check-release.mjs` passes)
- [ ] README / `.env.example` updated if an environment variable, route or deployment step changed
- [ ] Documentation site changes: specs refreshed with `pnpm docs:sync-specs` (never edited by hand), new pages in `src/docs/lib/nav.ts`, `pnpm docs:check-labels` after manual edits, nothing from `docs-internal/` published
- [ ] UI text is pt-BR, accessible (labels, focus, contrast) and works on mobile
- [ ] No secrets, tokens or personal data added to code, tests or logs

## Multi-tenancy and security

- [ ] Links go through `storeHref` / `useStore().href` (no hard-coded `/s/...` or slug prefixes)
- [ ] Buyer actions still call the API from the browser (per-IP rate limits), not through this server
- [ ] Tenant-provided text is rendered as text, never as HTML
- [ ] Security headers/CSP unchanged, or the change is explained here (including `?preview=` framing)

## Screenshots / notes for the reviewer

<!-- Optional: before/after, preview URL, anything risky. -->
