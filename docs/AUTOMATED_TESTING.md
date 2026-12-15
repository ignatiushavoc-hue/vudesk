# VUDesk automated testing

## What runs automatically

The GitHub Actions workflow in `.github/workflows/ci.yml` runs on pushes to `main` and `staging`, pull requests targeting either branch, a daily schedule, and manual dispatch.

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
2. Runs desktop/mobile browser smoke tests.
3. Makes anonymous, read-only queries for open jobs and public creator profiles.
4. Signs in as both test identities and verifies their sessions.
5. Temporarily hides each test user's own profile, checks that the owner can still read it and the other user cannot, then restores the original visibility.
6. Creates a clearly tagged automated job using User A, verifies that User B can discover it but cannot edit it, and verifies that the poster cannot apply to their own job.
7. Submits an application as User B, checks that both applicant and poster can read it, confirms that the applicant cannot make the poster's decision, and has the poster shortlist it.
8. Starts the application-linked conversation, sends messages from both participants, temporarily blocks User B, verifies that old conversation history remains readable while new messages are rejected, then removes the temporary block.
9. Closes the automated job listing. The application and conversation/message history are intentionally retained in the isolated staging project for auditability.

The workflow uses only the publishable key and the two ordinary test accounts. It never uses a service-role key. Use dedicated staging test accounts, not real user accounts. If a run is interrupted during profile restoration or block cleanup, inspect the two test profiles and their directional block records in staging before the next run.

## Current coverage and limitations

The browser suite checks:
- The app responds and renders a non-empty root.
- The page title and visible VUDesk branding are present.
- No uncaught browser JavaScript errors occur during initial render.
- The mobile viewport does not have horizontal document overflow.
- A direct `/#portfolio` link restores the portfolio route and gives signed-out visitors a sign-in prompt.
- Signed-out visitors receive sign-in prompts on Applications and Messages.

The staging integration suite checks:
- Anonymous public reads for jobs and creator profiles.
- Password authentication for two distinct users.
- Hidden-profile row-level security between the two accounts.
- Job creation and public visibility, job-owner write restrictions, and self-application prevention.
- Application submission, participant read access, applicant decision restrictions, and poster shortlisting.
- Application-linked conversation creation and two-way message sending.
- Block enforcement while preserving access to prior conversation history.

It does not yet validate a third unrelated user's access to private applications/conversations, moderator queue access and moderation actions, account deletion, portfolio uploads, or every UI workflow. Moderator testing requires a separately provisioned moderator identity and should be added as a separate controlled test. Do not grant moderator access to either ordinary test account merely to make this suite pass.

## Reviewing results

Open the repository's Actions tab and select the latest `Staging integration smoke tests` run. Failed Playwright runs upload an HTML report and traces as workflow artifacts.
