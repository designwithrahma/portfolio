# CMS architecture and security boundaries

**Status:** implementation is present in the repository; no Supabase project is connected, no migration or Edge Function has been deployed, and no content has been published. This document describes the code, not a live service.

## Content flow

1. `src/cms/schema.ts` defines schema version 1 and maps the existing static portfolio into the first owner draft. The existing project registry remains the source of the four known projects: EchoRoom, DropRoom, MONO//SHIFT, and Tabula. Experience and education entries are initialized with `review` visibility and an explicit verification note.
2. `PortfolioProvider` loads the single `published_portfolio` row when browser Supabase configuration exists. If the service is unavailable or has no published row, the site keeps using bundled static content; it does not turn into a blank page.
3. The owner app at `/admin` uses Supabase Auth and calls `is_portfolio_owner`. There is no public registration. Draft writes go through `save_portfolio_draft`, which checks the expected version and validates the document in Postgres. RLS is the access-control boundary; client-side visibility checks are presentation only.
4. The preview at `/admin/preview` requires an owner session, loads the saved draft, and requests time-limited signed URLs for private draft images. It includes draft and review content but is not public.
5. Publishing first validates the stored draft on the server, checks the current published version, creates the public copies of media referenced by its public projection, then calls `publish_portfolio_draft`. That transaction rechecks both expected draft and published versions, sanitizes private fields, advances a monotonic public version, records revisions/audit events, and swaps the published snapshot. Draft-only uploads are not copied to public storage.
6. A live restore validates its revision and runs it through the public projection again before updating the public row. A draft restore is validated before storage. Restoring live content is an immediate public change.

## Database and storage

Migration: `supabase/migrations/20261103000100_portfolio_cms.sql`.

- `portfolio_owners` is provisioned out of band. Browser users can only read their own registry row; the browser cannot edit the owner list.
- `portfolio_drafts`, `content_revisions`, `media_assets`, and `audit_events` are owner-only under RLS.
- `published_portfolio` has public read access, but browser roles have no insert/update/delete grant. Published rows are written through owner-gated RPCs.
- `portfolio_public_projection` strips review/draft entries and private project verification notes before returning the public snapshot.
- Draft images live in private `portfolio-media-drafts`; the public bucket only receives copies during publish. The browser receives only the Supabase URL and public anon key; the service-role key is used by Edge Functions only.
- Image uploads are client-optimized to WebP, capped at 10 MB for the main image and 1 MB for the thumbnail, and limited to 50 uploads per owner per hour. The Edge Function checks the WebP container signature, MIME, dimensions, and owner authorization. Signature/MIME checks are not a substitute for a full server-side image decoder.
- A referenced image cannot be deleted. Historical revisions are currently retained without a pruning control, so a media asset referenced by history may remain undeletable through the UI. No automated retention cleanup is implemented.

## Public integrations

The provider-backed project collection is consumed by the Work window, desktop project layer, Quick Look, project details, folders, terminal, launchers, command palette, menus, and mobile action sheet. About, Resume, Services, Contact, app visibility, dock order, social links, CMS pages, footer, selected branding, and SEO fields also read the central document.

Pages open with the hash route `#/page/{slug}`. `ContentPageWindow` renders `page.blocks` in their existing array order; there is no `ContentBlock.order` field. Page content is plain text and typed data, never executed HTML. Link, image, and embed URLs are checked at the rendering boundary as well as during save/publish validation.

Some legacy experiences deliberately remain static or local: Notes and the Reviews/Mail inbox read the existing `PORTFOLIO_CONFIG`; there is no testimonial collection in the CMS schema. Paint signatures are browser-local, not a submitted public guestbook. The built-in animated wallpaper is the only wallpaper; the CMS does not offer a selector. These features must not be represented as CMS-managed or remotely persisted.

## Contact and SEO limitations

- Contact form validation prepares a `mailto:` handoff to the visitor's configured email client. It does not send, queue, or store the message, and the UI does not claim otherwise.
- Title and common metadata are updated client-side. This Vite single-file SPA does not pre-render project/page-specific metadata for social crawlers; deployment behind a static host does not change that limitation.
- Public routes use hash navigation. The owner routes `/admin` and `/admin/preview` need the hosting platform's SPA fallback/rewrite to `/index.html`.

## Key files

- Schema, initial document, validation, public projection and runtime mapping: `src/cms/schema.ts`
- Public/preview provider and media resolution: `src/cms/PortfolioProvider.tsx`, `src/cms/supabase.ts`
- Owner auth/admin/preview/editors/media: `src/admin/`
- Routing and client-side public metadata: `src/App.tsx`
- Migration and Edge Functions: `supabase/`

## Deployment gate

Do not treat this code as an active CMS until the migration is applied, the owner user is provisioned, the Edge Functions are deployed, browser environment variables are configured, and the documented smoke tests pass. See `docs/deployment-guide.md` and `docs/security-review.md`.
