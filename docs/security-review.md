# Security review and release limitations

This is a code review of the current worktree, not a penetration test or proof of a deployed Supabase configuration. PGlite with Auth/Storage stubs exercised migration parsing, validation/projection, draft save, publish, draft/live restore, stale-version rejection, and storage policy definitions; it is not a Supabase deployment or RLS integration test. No production data or public snapshot has been changed. `npm audit` reported zero known vulnerabilities for the current lockfile; recheck before release.

## Controls present in source

- Browser configuration contains only the Supabase URL and public anon key. Service-role use is confined to Edge Function server code.
- Admin sign-in uses Supabase Auth; owner access is checked against a protected owner registry. There is no public registration flow.
- Draft/history/media/audit tables use RLS. Public clients can only select the published snapshot; write operations use owner-gated RPCs/Edge Functions.
- Draft save and both restore targets check expected versions; publish validates the stored draft before any private image promotion and checks both the draft and current published versions again in the transactional publish RPC. Published version numbers advance independently from draft versions, including after live rollback.
- Schema-v1 is closed to unknown object keys so unrecognized fields cannot be copied into a published snapshot. Known private project notes and experience/education verification notes are removed by the public projection.
- A live restore validates the selected revision and applies the public projection again. Draft restore is validated before it is written.
- Upload and deletion are owner-gated. Browser roles have no direct storage write policies; upload, promotion, and deletion use owner-checked Edge Functions. Uploads are bounded by size, MIME/container signature, reported dimensions, and an owner rate limit; private storage is not public. These checks do not perform full server-side image decoding.
- Page/project/contact links are validated at the server boundary and rendered through link/image/embed allowlists. Arbitrary HTML or JavaScript is not an editable page-block feature.
- Admin and preview routes add `noindex,nofollow,noarchive` metadata. Unsaved editor changes have a browser leave warning and confirmation before restore/sign-out.

## Known gaps and follow-up work

1. **No deployment verification:** SQL RLS, function privileges, Supabase Storage behavior, Auth settings, and function secrets must be tested in a disposable project before production.
2. **Optional MFA:** the UI can enroll/remove TOTP factors, but owner RPCs do not enforce an AAL2 session and login does not challenge for a second factor. Do not describe MFA as mandatory or enforced without adding the challenge flow and server-side assurance checks.
3. **Publish media cleanup:** public media is copied before the transactional snapshot swap. If a later copy or the version check fails, copied objects can remain as unreferenced objects in the public bucket. They are absent from live content, but anyone who already knows the UUID path can request them. Add safe orphan reconciliation before relying on privacy for sensitive imagery.
4. **Signed draft URLs:** private-media preview URLs are bearer credentials with a one-hour lifetime. Signing out clears them from the preview UI, but already-issued URLs are not revoked and may continue working until expiry. Use a shorter lifetime if the draft media is sensitive.
5. **Media history retention:** revisions have no pruning UI or automatic retention cleanup. Referenced historical media can remain undeletable; already-promoted public objects remain public until they are safely removed by trusted operations.
6. **Upload decoding:** the server checks WebP signature/MIME and limits, but trusts the browser-provided dimensions and does not fully decode/re-encode images server-side. Consider a server-side decoder if uploads become a higher-risk surface.
7. **Request limits/rate limiting:** upload rate limiting is a per-owner count-then-upload check, not an atomic quota, so concurrent uploads may exceed 50 per hour. There is no custom rate limit for sign-in, publish, restore, or other admin RPCs beyond provider controls.
8. **Public SPA metadata:** SEO and social metadata are client-side. Crawlers may not receive a CMS-updated title, image, canonical URL, or project-specific metadata without pre-rendering/server rendering.
9. **CORS:** Edge Function CORS allows `*`, but requests still require a bearer token, Supabase JWT verification, and owner authorization; no cookie-based cross-origin credentials are enabled. Restrict origins to the production/admin domains if the deployment setup supports a stable allowlist.
10. **Recovery/backup:** the application has revision history, not a backup of the Supabase project. Back up the database and both storage buckets independently.
11. **Contact:** the form hands off to `mailto:`. There is no email delivery API, server-side validation/queue, spam filtering, or server receipt.

## Required before release

- Apply the migration to a disposable Supabase project and exercise anonymous, owner, and non-owner policies.
- Deploy functions and verify server-side secrets are set only in the Supabase secret manager.
- Test invalid schemas, hidden/review entries, stale versions, media privacy, publication failure, deletion checks, and live/draft restores.
- Decide whether MFA must be mandatory; if yes, implement an Auth step-up challenge and require adequate assurance for writes at the server/database boundary.
- Decide a media/revision retention and backup policy; implement reconciliation for orphan public media after partial publish failures.
- Run `docs/testing-guide.md`, then perform visual checks on desktop and physical mobile devices.
