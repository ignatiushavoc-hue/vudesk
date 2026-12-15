# VUDesk automated testing

## What runs automatically

The GitHub Actions workflow in `.github/workflows/ci.yml` runs on pushes to `main`, pull requests targeting `main`, a daily schedule, and manual dispatch.

The standard CI pipeline installs dependencies, type-checks and builds the app, runs Playwright smoke tests in desktop and mobile Chromium, and uploads a report if tests fail. The scheduled/manual availability job checks that the production homepage responds and serves the VUDesk title.

## Staging integration smoke tests

The separate `.github/workflows/staging-integration.yml` workflow is manual-only and is locked to the staging Supabase project reference `hlynmdrdvwtybeuhkpvb`.

Add these GitHub repository secrets before running it:

- `VITE_SUPABASE_URL`: the staging project's Project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the staging project's publishable key (or legacy anon key).

Do not use a service-role key. Do not use production credentials. The test script rejects any Supabase URL other than the exact staging project host.

The staging workflow:
1. Builds VUDesk with staging Supabase settings embedded.
2. Runs the existing desktop/mobile browser smoke tests against that build.
3. Makes anonymous, read-only queries for open jobs and public creator profiles.
4. Fails if either public query returns a Supabase error.

These checks do not create, edit, or delete records. They verify that the frontend can connect to the intended staging project and that the two public discovery queries are available. An empty result is allowed because staging may not contain sample listings yet.

## Current coverage and limitations

The browser suite checks:
- The app responds and renders a non-empty root.
- The page title and visible VUDesk branding are present.
- No uncaught browser JavaScript errors occur during initial render.
- The mobile viewport does not have horizontal document overflow.
- A direct `/#portfolio` link restores the portfolio route and gives signed-out visitors a sign-in prompt.
- Signed-out visitors receive sign-in prompts on Applications and Messages.

The staging integration suite additionally checks anonymous public reads for jobs and creator profiles.

This is still not full product acceptance testing. It does not yet create accounts, post jobs, apply, send messages, report users, moderate content, upload portfolio images, or delete accounts.

## Next authenticated test phase

Before adding write-path tests, provision dedicated disposable staging identities for:
- An ordinary user who posts jobs.
- A second ordinary user who applies and messages.
- A moderator identity with moderator privileges.

Use only staging accounts and staging data. Do not expose a service-role key or database password to Playwright. Make test data deterministic and ensure cleanup removes only records created by the test run. Account deletion tests must use a separate disposable identity and must never run against production.

## Reviewing results

Open the repository's Actions tab and select the latest `Staging integration smoke tests` run. Failed Playwright runs upload an HTML report and traces as workflow artifacts.
