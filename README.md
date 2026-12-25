# VUDesk

VUDesk is an independent, adults-only creative job board for the IMVU community. It helps people discover creative opportunities, find creators, publish portfolios, submit and review applications, and communicate about potential projects. An account is required for posting, applying and other account features; users must be at least 18. The date of birth supplied at signup is a self-declaration used for eligibility and is not independent identity or age verification.

VUDesk is not a dating service, employer, recruitment agency or contracting party, and is not affiliated with IMVU. It does not hold funds, provide escrow, process payments for creative work, guarantee payment or delivery, supervise work, or resolve private payment disputes. Members independently decide whether to work together and arrange any project agreement and payment directly.

Some legacy commission listing/request functionality remains in the current codebase. Its presence does not mean VUDesk processes or guarantees project payments or delivery; review the live product scope before describing those legacy features as a core offering.

## Stack

- React + TypeScript + Vite
- Supabase Auth, Postgres, Row Level Security, and Storage
- Custom CSS
- Lucide React icons

## Current product areas

- Public job discovery, search, category filters, job details, and job posting
- Poster-side job management: edit, pause, resume, close, and reopen listings
- Creator directory, public profiles, and portfolio management
- Applications, application review, and poster-side applicant decisions
- Shared messaging inbox, notifications, blocking, and reporting; users exchange external contact details voluntarily in conversations
- Legacy creator commission workspace and client invite flow
- Public commission service listings and client request forms
- Moderator report review and suspension controls
- Light, dark, and system appearance preferences

Feature presence in the interface does not by itself mean every workflow has passed end-to-end testing. See [the implementation audit](docs/IMPLEMENTATION_AUDIT.md) for known verification gaps and release-readiness work.

## Local development

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
```

## Environment and deployment

The app requires the Supabase project URL and anon/publishable key to be configured in the deployment environment using the variable names referenced by `src/lib/supabase.ts`.

For Cloudflare Pages, use:

- Build command: `npm run build`
- Build output directory: `dist`

Do not commit service-role keys or other privileged credentials to the frontend repository.
