# Architecture and baseline audit

**Audit date:** 2026-11-03 (UTC)  
**Repository:** `designwithrahma/portfolio`  
**Audited revision:** `126a1b6b1337409face69c6c8db96254e482465c` (`Remove broad preview host allowance`)

## Current implementation snapshot

The audit below records the pre-CMS baseline at the revision above. The current worktree adds a versioned Supabase-backed owner CMS, published-content provider, private-media workflow, owner preview, and responsive admin screens. It also connects the existing public shell and content windows to the shared provider while retaining bundled static content as the no-backend fallback.

- Schema/provider/admin: `src/cms/` and `src/admin/`; migration/functions: `supabase/`.
- Owner pages are `/admin` and `/admin/preview`; published page content uses `#/page/{slug}`. Page blocks render in their array order; the schema does not define `ContentBlock.order`.
- Known registered projects remain EchoRoom, DropRoom, MONO//SHIFT, and Tabula. Haction Lanka, Vaasi Rate, and existing education entries start in `review`.
- Contact uses a validated `mailto:` handoff. There is no email-delivery backend.
- Browser title/description metadata is client-side, so crawlers may need server rendering or pre-rendering for updated social metadata.
- **Not deployed:** Supabase is not configured; the migration and Edge Functions have not been executed; no CMS content has been published; production has not changed.
- **Verification:** see `docs/testing-guide.md` for the current typecheck/build/browser status. Browser and live Supabase tests are release gates.
- The working branch is `arena/3f4abb44-portfolio`; the changes remain uncommitted and unpushed. The provider-side checks on PR #1 were failing at baseline and have not been diagnosed here.

The original baseline and proposed migration notes below describe the audited revision, not the current application state.

## Git safety and delivery context

- The active worktree is `arena/3f4abb44-portfolio`, clean at the start of this execution. There are no staged, unstaged, or untracked owner changes to back up.
- No upstream is configured for the active branch. `origin` points to `https://github.com/designwithrahma/portfolio.git`; local `origin/main` is `f504473`.
- The checked-out commit is the head commit of open PR #1 (`arena/bef7126c-portfolio` → `main`, `126a1b6`). The active Arena branch is branch-locked; work must remain on it. Any later PR from this branch is therefore stacked on PR #1 and must use PR #1's head as its base until PR #1 is merged.
- PR #1 reports 24 changed files and 621 additions / 126 deletions. Its Cloudflare Pages and Workers Builds checks are failing. This checkout does not contain a Cloudflare/Vercel configuration or GitHub Actions workflow, so the provider-side failure cannot be diagnosed from this repository alone.
- The previous-session claim that a later content overhaul added DAYFORM, IDEAVAULT, and Moni is **not present** in this checkout. The actual project registry contains EchoRoom, DropRoom, MONO//SHIFT, and Tabula. No recovery copy of the claimed overhaul exists in the clean worktree or visible local refs. Those absent projects and their assets must not be invented.
- The checkout is shallow and contains only the current PR head and `origin/main` tip as available history. `node_modules`, `dist`, and `index.zip` are tracked in the repository; avoid broad cleanup or regenerating them as part of this pass.

## Existing stack

| Area | Current implementation |
| --- | --- |
| UI | React 19.2.6 with TypeScript 5.9, mounted from `src/main.tsx` |
| Build/dev | Vite 7.3 with React and Tailwind CSS 4 Vite plugins; `vite-plugin-singlefile` is enabled |
| Styling | Tailwind CSS 4 utilities plus `src/index.css`; Geist Sans/Mono and Instrument Serif |
| Animation/icons | Framer Motion 13 and Lucide React |
| Routing | No router dependency. Public destinations are parsed from `location.hash` and represented as managed desktop windows. There is no `/admin` route yet. |
| State | React component state; window geometry/preferences and several utilities use browser storage via `src/utils/storage.ts`; no application server or shared database |
| Tests | A Playwright browser regression script exists, but `playwright` is declared in `package.json` and absent from installed `node_modules`; no browser executable was found in the environment during baseline inspection |
| Styling configuration | Tailwind v4 is loaded through `@tailwindcss/vite`; there is no separate Tailwind config file |
| Deploy | No checked-in deployment workflow, provider configuration, database migration, or `.env` file was found |

## Application structure and reusable systems

- `src/components/portfolio/DesktopShell.tsx` is the main operating-system shell. It coordinates desktop icons, system menus, context menus, app launchers, overlays, dock, windows and app state.
- `WindowManager.tsx` maps the existing app/window types to window content; `WindowShell.tsx` provides desktop drag/resize/snap behavior and mobile full-screen sheets.
- `Dock.tsx`, `AppsLauncher.tsx`, `MobileAppsLauncher.tsx`, `CommandPalette.tsx`, `ContextMenu.tsx`, `MobileActionSheet.tsx`, `QuickLookModal.tsx`, and `LightboxModal.tsx` provide navigation and overlays.
- Existing app windows include Work, project detail, About, Services, Contact, Finder folders, Terminal, Settings, Resume, Notes, Reviews/Mail, Paint, Arcade, Estimator, Diagnostics, and Playground, plus desktop widgets and system menus.
- Public state is currently source-driven. `src/config/projects.ts`, `src/config/portfolio.ts`, `src/config/services.ts`, `src/config/reels.ts`, `src/config/folders.ts`, and `src/data/media.ts` are the primary content/config registries. `src/data/projects.ts` and `src/data/socials.ts` are compatibility exports. Components import these values directly, so there is not yet one async content provider to connect to persisted publishing data.
- Project images live under `src/assets/projects`; the animated wallpaper and poster live under `public/assets`. `src/data/media.ts` also contains remote Pexels URLs. The owner-provided-assets and Unslop audits are in `docs/owner-assets.md` and `docs/unslop-audit.md`.

## Baseline content and integrity notes

- The checked-out project config contains four projects: EchoRoom, DropRoom, MONO//SHIFT, and Tabula. DropRoom and Tabula use generated text-based cover art; galleries for the current projects are empty. This is recorded in `docs/owner-assets.md`.
- Current static profile configuration contains experience entries for Haction Lanka and Vaasi Rate and an education entry. These are owner-supplied source statements, not independently verified facts. The CMS migration must not publish these into a new published snapshot without explicit owner review. No CV, playable reel, or authenticated contact-message backend is configured.
- The content names DAYFORM, IDEAVAULT, and Moni are absent; projects named in the prompt such as Bizerax, Siddhavanam, or Voxel appear only as asset filenames in this checkout, not as entries in the current project registry. Do not fabricate their metadata.
- Existing project links and profile statements are preserved as source content. Their external reachability and factual accuracy were not verified in the baseline audit.

## Current product strengths

- The desktop/macOS identity and extensive OS interactions are already established and should remain the primary desktop experience.
- The mobile shell already has dedicated full-screen windows/sheets, safe-area use, touch action sheets, a dedicated app launcher, and a dock with overflow behavior.
- The existing regression script covers several important desktop and mobile interactions and reduced-motion behavior.
- The existing Unslop refinement audit documents previous work; this execution should extend it rather than replace the style system.

## Baseline weaknesses / risks

1. **No owner persistence or auth:** all publishable content is static TypeScript; there is no database, auth provider, media service, or protected admin route.
2. **Content coupling:** many windows import static config at module level. Dynamic content needs a single typed published-content provider and targeted consumer integration rather than a second independent project list.
3. **Draft privacy:** public static bundles are not an acceptable place to store CMS drafts. Drafts must be stored behind server-enforced authorization, while a separate public table/API exposes only a published snapshot.
4. **Media lifecycle:** public app images are a mixture of imported local files and external image URLs. There is no upload, validation, replacement, usage tracking, or protected deletion workflow.
5. **Routing/SEO:** the public app uses hash navigation and a single-file Vite build; project URLs are not independently server-rendered pages. Public metadata is mostly static in `index.html` and `App.tsx`; admin routes need `noindex` protection.
6. **Validation gap:** the Playwright test dependency is missing from the installed environment and no Chromium/Firefox/WebKit executable was detected. Physical iOS Safari/Android Chrome testing is unavailable here.
7. **Deployment ambiguity:** two provider checks on PR #1 failed, while deployment configuration is absent from the repository. Do not delete or add provider infrastructure based only on a check label.
8. **Repository hygiene:** `node_modules`, `dist`, and a 2.3 MB `index.zip` are tracked. This pass must avoid updating vendor/build artifacts unless explicitly required.

## Proposed migration strategy

1. Preserve the current React/Vite/macOS architecture and static config as the no-backend fallback.
2. Add a typed, versioned content document adapter which maps the existing project, profile, social and service registries into one schema. Keep existing IDs stable.
3. Add a Supabase-backed implementation only when `VITE_SUPABASE_URL` and the public anon key are configured. Use provider Auth for login, Postgres RLS for server-enforced owner-only draft operations, a separate public published snapshot, storage policies, revision history and audit events. Never put a service-role key in client code.
4. Keep drafts private and persist them separately from the published record. Use an atomic database function for publish/rollback. Public read access must be limited to the published snapshot; no client-side visibility toggle is authorization.
5. Connect existing app windows to a shared content hook in stages, beginning with Work/project details, About, Services, Contact, Finder references and search. Avoid duplicating project data across windows.
6. If provider credentials are absent, build and type-check the compatible UI, schema/migrations, and setup guide, but mark live auth, remote persistence, uploads and publishing as blocked—not complete.
7. Treat the existing current branch as a stack on PR #1. Do not switch branches, reset, clean, or force-push. If a PR is created, base it on PR #1's source branch and merge PR #1 first.

## Design direction (Unslop reference)

- **Product:** a personal, macOS-inspired portfolio that helps visitors discover real work and contact the owner.
- **Character:** expressive, calm, exact.
- **World:** a familiar creative workstation—quiet OS chrome around the owner's actual artwork and project imagery.
- **Moments:** the existing animated desktop artwork and authentic project covers; no replacement hero art or invented evidence.
- **Signature:** the existing draggable window-and-dock language, adapted to a clear touch-first sheet on phones.

The direction follows Unslop's CC BY 4.0 guidance: retain the product's identity, audit before restyling, keep chrome quiet, use consistent spacing and typography, preserve authentic visuals, and add motion only when it supports the interaction. Reference: [heydamir/unslop](https://github.com/heydamir/unslop), reviewed 2026-11-03.
