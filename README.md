# Designwithrahma portfolio

An interactive desktop portfolio built with React, TypeScript, Tailwind CSS, and Vite. Open **Work** to browse projects, **Services** to explore offerings, or **Contact** to send an enquiry. `Ctrl/Cmd + K` opens the command palette; project links such as `/#/work/echoroom` open directly.

The public site retains bundled static content as a fallback and can use an optional Supabase-backed owner CMS. Drafts stay private; only a server-validated published projection is public when the CMS is configured. The CMS migration and Edge Functions are source only until an operator deploys them. This repository contains no credentials, provisioned owner account, or live publishing backend.

## Run locally

Use Node.js 22 LTS (22.12 or newer) and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Install dependencies from `package-lock.json` on each machine; do not copy `node_modules/` between platforms.

## Check a change

```sh
npm run typecheck                    # TypeScript only; no generated files
npm run build                        # type-check, then create dist/
npx playwright install chromium      # first time, or after a Playwright upgrade
npm test                             # Playwright tests against a production preview
npm run test:browser                 # supplementary browser regression script
```

Rebuild before rerunning tests after source changes. On Linux, `npx playwright install --with-deps chromium` also installs system libraries. The Playwright tests use port 4173; stop any manual preview on that port first. GitHub Actions runs the typecheck, build, and test suite on pushes and pull requests. See [Testing guide](docs/testing-guide.md) for CMS and browser coverage.

## Edit the content

| File | What to edit |
| --- | --- |
| `src/config/portfolio.ts` | Identity, email, optional contact endpoint, socials, résumé, notes, testimonials, and runtime page metadata |
| `src/config/projects.ts` | Project IDs, case studies, images, and live URLs. Keep published IDs stable for shared links. |
| `src/config/folders.ts` | Folder titles and the project IDs they contain |
| `src/config/services.ts`, `src/config/reels.ts` | Services and reel categories, thumbnails, and embeds |
| `src/data/media.ts`, `public/assets/` | Wallpaper video sources, static poster, and other media |
| `index.html` | Initial page metadata, social previews, and structured data for crawlers |

**Contact delivery:** Without a configured `contact.formEndpoint`, the Contact window hands the message to the visitor's email client with a prefilled `mailto:` draft; it does not send or store messages. To accept submissions directly, configure a public endpoint that accepts a `FormData` POST with `name`, `email`, and `message`, allows requests from the deployed origin, and returns a successful HTTP status only when accepted. Never put a private API key in client config. When CMS content is active, the recipient address and public contact details come from the published document.

## Deploy

On a static host, set the install command to `npm ci`, the build command to `npm run build`, and the publish directory to `dist/`. Publish the **entire directory**: JavaScript and CSS are inlined in `dist/index.html`, but wallpaper videos and the poster are separate files under `dist/assets/`. Current media URLs expect the site at the origin root. Hash routes do not require server-side routing; `/admin` and `/admin/preview` require the host's SPA fallback. See the [deployment guide](docs/deployment-guide.md).

Run `npm run preview` to check the production build locally. Dependencies, generated output, browser test artifacts, and the old source ZIP are not tracked.

## CMS setup and operating guides

- [CMS architecture and security boundaries](docs/cms-architecture.md)
- [Owner guide](docs/owner-guide.md)
- [Deployment guide](docs/deployment-guide.md)
- [Testing guide](docs/testing-guide.md)
- [Mobile/responsive audit](docs/mobile-responsive-audit.md)
- [Security review and known limitations](docs/security-review.md)
- [Architecture and baseline audit](docs/architecture-and-baseline-audit.md)
