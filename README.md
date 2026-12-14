# Designwithrahma portfolio

A React/Vite portfolio presented as an interactive desktop workspace, with a static-content fallback and an optional Supabase-backed owner CMS. The public site continues to work without Supabase; drafts stay private and only a server-validated published projection is public when the CMS is configured.

## Run locally

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run build
npx tsc --noEmit
```

The repository includes a Playwright regression script:

```bash
npm run test:browser
```

The test requires a Chromium executable. See [Testing guide](docs/testing-guide.md) for setup and coverage.

## CMS setup and operating guides

- [CMS architecture and security boundaries](docs/cms-architecture.md)
- [Owner guide](docs/owner-guide.md)
- [Deployment guide](docs/deployment-guide.md)
- [Testing guide](docs/testing-guide.md)
- [Mobile/responsive audit](docs/mobile-responsive-audit.md)
- [Security review and known limitations](docs/security-review.md)
- [Architecture and baseline audit](docs/architecture-and-baseline-audit.md)

The migration and Edge Functions are source only until an operator deploys them to a Supabase project. This repository does not contain credentials, a provisioned owner account, or a live publishing backend. Contact requests are handed to the visitor's email client with `mailto:`; the site does not send or store messages.
