# Deployment guide

**Current status:** deployment has not been performed. Supabase is not configured, the migration and Edge Functions have not been executed/deployed, no content has been published, and production has not changed. Treat the following as an operator checklist, not evidence of a live CMS.

## Requirements

- Node.js 22 or newer (the pinned Supabase JS package requires Node 22+).
- A Supabase project and the Supabase CLI authenticated on the operator's machine.
- A static host that serves the Vite `dist/` output and falls back/re-writes `/admin` and `/admin/preview` to `/index.html`.
- The owner can provision the Auth account and insert its UUID into the private `portfolio_owners` table.

## 1. Configure browser environment values

Copy `.env.example` to `.env.local` and fill in the project's URL and public anon key:

```sh
cp .env.example .env.local
```

Set these values in the hosting dashboard for production builds as well:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

These are browser-visible values. They are not service credentials; authorization depends on Supabase Auth, RLS, and the owner-gated functions. **Never** put `SUPABASE_SERVICE_ROLE_KEY` or any service-role secret in a `VITE_*` variable, `.env.example`, Git, or browser code. `.env*` files are ignored except the example template.

Configure Supabase Auth's **Site URL** to the canonical production origin and add the exact `${SITE_ORIGIN}/admin` callback to the allowed redirect URLs (also add any required development origins). Password reset links return to `/admin` so the app can handle Supabase's `PASSWORD_RECOVERY` event; Supabase rejects redirect targets that are not allowlisted.

Without both browser values, the public site uses bundled content and `/admin` displays setup guidance. With the values set but no published row, the public site still falls back to bundled content.

## 2. Apply the database migration

From the repository root, authenticate with Supabase CLI, link to the intended project, inspect the target, then push the checked-in migration:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

The migration is `supabase/migrations/20261103000100_portfolio_cms.sql`. Review it against the target project's existing schema before applying. It creates owner/draft/published/revision/media/audit tables, RLS policies, RPCs, and the private/public image buckets. Do not run it against a production project until you have a database backup and have reviewed the SQL.

## 3. Provision the owner account

Create the owner's Auth user through the Supabase Dashboard (there is no public registration route). After the user exists, obtain its Auth user UUID and insert it through the Dashboard SQL editor or a trusted migration/operations tool:

```sql
insert into public.portfolio_owners (user_id)
values ('YOUR_AUTH_USER_UUID');
```

The browser cannot add or modify owner rows. Do not paste credentials or service-role secrets into chat or source control. If more than one owner is provisioned, each must be individually reviewed and protected by the provider's account security settings.

## 4. Deploy the Edge Functions

Deploy the functions listed in `supabase/config.toml`:

```sh
supabase functions deploy upload-image
supabase functions deploy publish-portfolio
supabase functions deploy delete-image
```

They require an authenticated bearer token and verify the user against `portfolio_owners`. The managed Supabase Edge runtime provides the project URL/anon/service-role environment values. For a self-hosted runtime, configure those server-side in its secret manager; never expose the service-role key to the browser. The service-role key is used only by trusted server code for storage promotion and owner-controlled operations.

## 5. Build and publish the static site

```sh
npm install
npm run build
```

Deploy the complete `dist/` directory, including copied wallpaper media, not just `index.html`. Configure the static host to serve `index.html` for `/admin` and `/admin/preview`; the app selects these routes from `location.pathname`. The public portfolio's project/page navigation is hash-based (`#/...`).

The host must accept the preview origin. Do not use browser code that calls `localhost`; all CMS requests use the configured Supabase URL. Metadata updates are client-side and are not equivalent to server-side rendering for social crawlers.

If the normal package shims fail in a constrained checkout with `Permission denied`, the equivalent direct local commands are:

```sh
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
```

The repository currently has no checked-in provider-specific deployment configuration. Verify the actual host's build command, root directory, Node version, environment variables, fallback rules, and logs before deploying.

## 6. Post-deployment smoke test

1. Visit `/` with no published snapshot. The bundled public portfolio should still render.
2. Visit `/admin` while signed out. Confirm only the sign-in form appears; confirm there is no sign-up and the route is marked `noindex`.
3. Sign in as the provisioned owner. Confirm a non-owner account receives no editor controls.
4. Save the initial draft. Confirm experience and education remain in `review`; confirm no draft row or private media is readable anonymously.
5. Upload a test image, attach it to draft content, save, and preview. Confirm private preview uses signed URLs and the image does not resolve through the public bucket before publish.
6. Publish approved test content. Confirm only published/review-filtered content appears publicly and only referenced images are promoted.
7. Try invalid URLs/schema values and a stale draft version. Confirm the save/publish fails without replacing the prior public snapshot.
8. Restore a published revision in a test project and verify it is validated and re-projected before becoming live.
9. Submit the Contact form and confirm it opens the visitor's email client with a prefilled message; it should not claim the message was delivered.
10. Test `/admin/preview` from a signed-out session and a non-owner account; both must be denied.

## Rollback and operations

Use Publishing History to restore a known-good published revision (after reviewing the confirmation) or restore a revision to draft first. Live restore is immediate. Take Supabase database and storage backups independently; the CMS UI does not provide project-level backups. Monitor Edge Function logs and database errors after deployment. If a secret is exposed, rotate it in Supabase and redeploy the trusted function.
