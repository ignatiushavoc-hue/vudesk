# VUDesk automated testing

## What runs automatically

The GitHub Actions workflow in `.github/workflows/ci.yml` runs on pushes to `main`, pull requests targeting `main`, a daily schedule, and manual dispatch.

The current CI pipeline:

1. Installs dependencies.
2. Runs `npm run build` (TypeScript project checks and Vite production build).
3. Installs Chromium.
4. Runs Playwright smoke tests against the built production bundle in desktop and mobile Chromium contexts.
5. Uploads the HTML Playwright report when a test fails.

The scheduled/manual availability job checks that `https://vudesk.pages.dev` responds and serves the VUDesk page title.

## Current coverage and limitations

The browser suite currently checks:

- The app responds and renders a non-empty root.
- The page title and visible VUDesk branding are present.
- No uncaught browser JavaScript errors occur during initial render.
- The mobile viewport does not have horizontal document overflow.
- A direct `/#portfolio` link restores the portfolio route and gives signed-out visitors a sign-in prompt instead of silently sending them to job discovery.

These are smoke tests, not complete product acceptance tests. They do not currently create accounts, post jobs, apply, send messages, report users, moderate content, upload portfolio images, or delete accounts.

## Supabase integration testing — required setup

Do not point destructive tests at the production Supabase project. Create a separate Supabase staging/test project and apply the repository migrations to it first.

When the isolated project is ready, add GitHub Actions repository secrets for:

- `VITE_SUPABASE_URL`: staging project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: staging publishable/anon key only.
- `E2E_TEST_USER_EMAIL`: dedicated disposable test user.
- `E2E_TEST_USER_PASSWORD`: password for that disposable user.

Never add a service-role key, database password, account-deletion secret, or production credential to browser-test environment variables. Do not expose secrets with `VITE_` except the staging URL and publishable key; Vite variables are embedded into browser assets.

The staging project should contain no real user data. Use dedicated disposable identities for at least:
- an ordinary user who posts jobs,
- a second ordinary user who applies and messages,
- a moderator identity with moderator privileges.

Before enabling write-path E2E tests, make test data deterministic and ensure cleanup removes only records created by the test run. Account deletion tests must use a separate disposable identity and must not run against production.

## Next coverage to add

1. Public job discovery and public creator profile visibility.
2. Authentication: signup, login, logout, password recovery.
3. Job lifecycle: create, edit, close, reopen.
4. Application lifecycle: submit, shortlist, accept/connect, decline, withdraw, duplicate prevention.
5. Messaging: send, receive, edit/delete, report, block, blocked-user send denial.
6. Moderation: report queue visibility, moderator-only actions, suspension enforcement.
7. Portfolio upload validation and access control.
8. Account deletion using a disposable account.

## Reviewing results

Open the repository's Actions tab and select the latest `VUDesk CI` run. Failed Playwright runs upload an HTML report and traces as workflow artifacts. A passing build alone does not certify authenticated workflows or database security.
