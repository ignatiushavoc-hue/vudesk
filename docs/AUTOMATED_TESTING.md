# VUDesk automated testing

## What runs automatically

The GitHub Actions workflow in `.github/workflows/ci.yml` runs on pushes to `main`, pull requests targeting `main`, a daily schedule, and manual dispatch.

The standard CI pipeline installs dependencies, type-checks and builds the app, runs Playwright smoke tests in desktop and mobile Chromium, and uploads a report if tests fail. The scheduled/manual availability job checks that the production homepage responds and serves the VUDesk title.

## Staging integration smoke tests

The separate `.github/workflows/staging-integration.yml` workflow is manual-only and is locked to the staging Supabase project reference `hlynmdrdvwtybeuhkpvb`.

Configure these secrets in the GitHub Actions environment named `staging`:

- `VITE_SUPABASE_URL`: the staging project's Project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the staging project's publishable key (or legacy anon key).
- `STAGING_USER_A_EMAIL` and `STAGING_USER_A_PASSWORD`: first ordinary staging test account.
- `STAGING_USER_B_EMAIL` and `STAGING_USER_B_PASSWORD`: second, separate ordinary staging test account.

Create the two test accounts in the staging Supabase project only. Confirm their emails so password sign-in works. They must be different accounts and must not be production accounts. Do not use a service-role key or database password. The workflow rejects any Supabase URL other than the exact staging project host.

The staging workflow:
1. Builds VUDesk with staging Supabase settings embedded.
2. Runs the existing desktop/mobile browser smoke tests against that build.
3. Makes anonymous, read-only queries for open jobs and public creator profiles.
4. Signs in as both test identities and verifies their sessions.
5. Temporarily hides each test user's own profile, checks that the owner can still read it and the other user cannot, then restores the original visibility.
6. Fails if a check fails or a profile visibility value cannot be restored.

The authenticated test changes only the two test profiles' `profile_visibility` values temporarily. Use dedicated staging test accounts, not real user accounts. If a run is interrupted during a restore failure, inspect those two profiles in staging and restore their previous visibility manually.

## Current coverage and limitations

The browser suite checks:
- The app responds and renders a non-empty root.
- The page title and visible VUDesk branding are present.
- No uncaught browser JavaScript errors occur during initial render.
- The mobile viewport does not have horizontal document overflow.
- A direct `/#portfolio` link restores the portfolio route and gives signed-out visitors a sign-in prompt.
- Signed-out visitors receive sign-in prompts on Applications and Messages.

The staging integration suite additionally checks anonymous public reads for jobs and creator profiles, authenticated password sign-in, and hidden-profile row-level security between two unrelated accounts.

This is not full product acceptance testing. It does not yet create jobs, apply, send messages, report users, moderate content, upload portfolio images, or delete accounts. Those need separate, deterministic tests and isolated test data. Moderator testing also requires a separately provisioned moderator identity; it is not included in this phase.

## Reviewing results

Open the repository's Actions tab and select the latest `Staging integration smoke tests` run. Failed Playwright runs upload an HTML report and traces as workflow artifacts.
