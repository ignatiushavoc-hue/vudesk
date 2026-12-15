# VUDesk

VUDesk is an independent platform for the IMVU creative community. It helps people discover creative jobs and creators, manage applications, present portfolios, and handle commission requests.

VUDesk is not affiliated with IMVU. Payments for work are arranged directly between clients and creators; VUDesk does not hold or intermediate those payments.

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
