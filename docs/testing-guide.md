# Testing guide

## Local checks

```sh
npm install
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
```

The direct `node` invocations avoid package shim permission issues observed in this constrained checkout. In a normal local setup, `npm run build` and `npx tsc --noEmit` are also expected to work.

The browser regression script expects a running Vite server and Playwright Chromium:

```sh
npm run dev -- --host 0.0.0.0
npm run test:browser
```

Optional overrides:

- `PORTFOLIO_TEST_URL` — another browser-facing Vite URL.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE` — path to an installed Chromium executable when Playwright's managed browser is unavailable.

The script covers desktop and mobile shell behavior, image viewing and focus return, window minimize/restore/maximize/resize, command palette/context menu, settings persistence, Services/Contact, estimator handoff, terminal, responsive dock widths, and emulated touch navigation. It also checks uncaught browser and console errors. It is not a real-device test and does not test Supabase.

## CMS manual verification

Run these only against a disposable Supabase project until the migration and access rules have been reviewed:

- **Owner boundary:** signed-out and non-owner sessions cannot load draft/history/media or use preview, upload, delete, save, restore, or publish. Authenticated browser roles cannot write directly to either storage bucket; uploads, promotion, and deletion go through the owner-checked Edge Functions.
- **Password recovery:** request a reset link, follow the provider link back to `/admin`, verify the dedicated new-password form appears, update the password, and confirm owner verification still runs.
- **Preview session:** open a preview in one tab, sign out in another, and confirm the preview clears draft content. With Supabase configuration absent, `/admin/preview` should show setup guidance rather than an endless loading state.
- **Restore/publish conflicts and versioning:** open two owner sessions, change the draft or publish in one, then try a stale restore or publish in the other; each should conflict instead of overwriting newer state. After restoring live history, publish a current draft and confirm published-version numbering still increases.
- **RLS:** anonymous access can read only `published_portfolio`; it cannot read `portfolio_drafts`, `content_revisions`, `media_assets`, `audit_events`, or the owner table.
- **Version conflicts:** open two owner sessions, save different revisions, and confirm the stale session receives a conflict instead of silently overwriting newer work.
- **Draft privacy:** upload a private image and reference it only in draft content. Confirm public storage does not serve it until the public projection references it and publish succeeds.
- **Publish transaction:** try a schema-invalid draft and a missing media reference. Confirm validation fails before media promotion and the existing public snapshot remains intact. Also simulate a media-copy failure or stale-version conflict after at least one promotion; verify the live row is unchanged and reconcile any unreferenced public objects (automatic orphan cleanup is not implemented yet).
- **Projection:** keep experience/education in `review`, remove a social link from public visibility, and populate project owner/verification notes. Confirm none appear in anonymous output after publish.
- **Restore:** restore an older revision to draft, then verify it remains private. Restore a published revision in a test project and verify it is revalidated/re-projected.
- **Deletion:** confirm deletion is rejected when an asset is referenced by current content or history. History pruning is not implemented, so a referenced historical asset may remain protected indefinitely.
- **Contact:** use a test recipient and confirm form submission only opens a `mailto:` URL. No HTTP email submission should occur.
- **Admin route:** confirm `/admin` and `/admin/preview` work with the static host's SPA fallback and contain `noindex,nofollow,noarchive` metadata.

## Verification status for this branch

- TypeScript: `node node_modules/typescript/bin/tsc --noEmit` passed after password-recovery integration, preview/session hardening, and the latest editor, provider, and restore changes.
- Production build: `npm run build` passed with Vite 7.3.8 after merging the current mainline checks and resolving overlapping shell/contact changes. The single-file output was about 2,032.38 kB (1,006.52 kB gzip). Generated output is ignored and is not treated as source of truth.
- Dependency audit: `npm audit --json` reported zero vulnerabilities for the merged lockfile. Recheck before deployment.
- SQL logic: the migration parsed in PGlite with local Auth/Storage stubs; the actual `createInitialDraft()` document passed server validation and projection, review entries were filtered, four known projects remained, and an injected unknown project field was rejected. Separate nested-item checks confirmed `ContentItem.image` is preserved and unsafe booking URLs are rejected. Stubbed owner RPC tests also exercised draft save, publish, draft restore, sanitized live restore, monotonic published-version increments after rollback, and stale publish/restore rejection. The migration defines no browser write policies on `storage.objects`; storage changes remain Edge-Function-only. The `CREATE EXTENSION pgcrypto` line was omitted because PGlite does not ship that extension. This is not a Supabase migration execution or RLS integration test.
- Browser regression: `npm test` discovered five Playwright cases, but all stopped before executing because the Playwright Chromium headless-shell binary is not installed in this environment. An earlier browser-regression attempt also could not launch Chromium because `libnspr4.so` and other NSS libraries were missing. No browser assertions have passed here; install Chromium and its system dependencies before release.
- Supabase migration/Edge Functions: not executed or deployed. No live Auth, media upload, publish, rollback, storage, or RLS behavior has been verified against a Supabase project.
- Physical iOS Safari/Android Chrome: not tested.
