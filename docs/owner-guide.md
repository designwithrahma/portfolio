# Owner guide

The control center is available at `/admin` after a Supabase project has been configured and the owner account has been provisioned. If the project is not configured, the route shows setup instructions; there is no demo login or public sign-up.

## First-time setup

Follow `docs/deployment-guide.md` before signing in. Password recovery is handled by Supabase Auth and returns to a dedicated password-update form. The first saved draft is initialized from the currently checked-in portfolio data. It includes only the four projects already in the source registry. Existing experience and education entries start in `review` state; verify those claims and publication permission before changing them to `published`.

## Edit, save, preview, publish

1. Choose a panel from the left navigation on desktop or the section picker on a small screen.
2. Make edits in Projects, Media Library, About, Services, Pages & Sections, Contact & SEO, or Appearance. Changes stay in the browser until **Save draft** is used.
3. Save creates a versioned private draft. If another owner session has saved since this page loaded, the version check rejects the save instead of overwriting it; reload and reconcile edits manually.
4. **Preview** saves pending edits first, then opens the saved draft in an owner-only preview. Private media uses signed URLs that expire after one hour.
5. **Publish** asks for confirmation, saves pending edits, validates again on the server, and publishes the public projection. Draft/review-only entries and private project notes are excluded. The existing public snapshot remains live if validation or publication fails.
6. Publishing History can copy a past revision into the draft or immediately restore a previously published revision to the live site. Live restore is immediate and requires confirmation.

Unsaved changes trigger a browser leave warning; restore and sign-out also explain when they would discard edits. Do not use **Save draft** as a substitute for **Publish**: saved drafts are not public.

## Working with images

- Upload JPEG, PNG, or WebP. The browser strips source metadata and encodes a resized WebP plus a thumbnail before upload. Main image maximum is 10 MB after optimization; thumbnail maximum is 1 MB.
- Add an image from Media Library in the relevant Project, About, or page-block editor. Alt text belongs to the content placement; a default can be copied from the media record when selected.
- The media focal point is applied when an asset is selected for project covers, galleries, and the profile image. Check both wide and portrait crops in the library.
- Replacing an image means uploading a new asset and changing the content reference. It does not mutate the live image before publish.
- Delete is blocked while an image is referenced by a draft, live content, or saved revision. There is no revision-pruning UI today; if history references an image, it cannot currently be deleted from the control center.
- A newly uploaded, unreferenced image remains private. Only images referenced by the public projection are copied to the public bucket during publish.

## Pages and blocks

Pages are reachable through the public hash route `#/page/{slug}`. The page list displays this route. **Add to public navigation** controls whether a published page appears in the launchers and command search; it does not make draft pages public. Move pages and content blocks with the visible controls. Block order is the array order shown in the editor. HTML/JavaScript is not supported; text is rendered as text. Video embeds are restricted to supported YouTube/Vimeo embed hosts.

Supported blocks include headings, text, image/gallery, project collections, card/item grids, FAQ, links/downloads, CTA, video, statistics, announcements, dividers, and two-column text. `ContentItem.image` is available for card-style items.

## Contact, SEO, and appearance

- Contact email, social URLs, booking/resume links, availability, and reply-time notes are public when included in the published snapshot. Contact requests use a `mailto:` handoff to the visitor's email app; no message-delivery backend is configured.
- Brand/title/description/canonical/share image/logo/favicon/footer fields are editable. Social crawlers may not see client-side metadata updates. Use the deployment note in `docs/cms-architecture.md` when evaluating SEO requirements.
- Visibility and dock order affect supported launchers; direct routes can remain reachable. Existing app links and local System Settings are not removed from the UI by a visibility change.
- Only the built-in animated wallpaper is available. A wallpaper picker is intentionally not exposed without additional approved local assets.
- TOTP setup/removal uses Supabase Auth. MFA is optional in this build; database owner checks do not enforce an AAL2 session. Configure provider-level MFA policy if mandatory MFA is required before production.

## History and recovery

Draft saves and publishes create history entries. History displays the latest 60 revisions and 30 audit events, while the database retains the records; no automatic retention or history-pruning tool is currently implemented. A draft restore remains private until separately published. A live restore changes public content immediately.

For Supabase recovery, export/back up the project's database and storage separately. This application does not provide a backup/restore UI for the Supabase project itself.

## Honest limitations

Notes and the Reviews/Mail inbox are legacy static content, not editable in this CMS. Paint/doodle state is stored locally in the visitor's browser and is not a public submission feature. There are no fabricated projects or testimonials; only owner-provided, source-registered content should be published.
