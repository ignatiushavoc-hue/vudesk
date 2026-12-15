# VUDesk implementation audit

Last reviewed: 2026-12-14
Branch: `main`
Review type: repository and migration source inspection. This is not a live penetration test or end-to-end verification of the deployed Supabase project.

## Current product

VUDesk is an independent IMVU creative job board and creator discovery platform. It supports job discovery and posting, creator profiles and portfolios, applications, direct messaging, and reporting/moderation.

Legacy commission management and public commission-request features remain in the codebase. They overlap with the newer job-board workflow; they have not been removed because the product decision is to finish and audit the website before deciding what to consolidate.

## Current implementation inventory

| Area | Source-level status | Remaining verification |
|---|---|---|
| Authentication | Email/password signup, sign-in, email confirmation, password reset and recovery flow are implemented. | Test full signup/reset/recovery journeys with real disposable accounts and production redirect settings. |
| 18+ eligibility | Signup requires a date of birth; database trigger rejects self-declared under-18 accounts and stores DOB in private account data. | This is self-declaration, not independent age verification. Do not describe accounts as age-verified. Decide whether provider-based verification is required before launch. |
| Profiles | Profile editing, private avatar storage, specialties/services, availability, and public/hidden visibility are implemented. | Test storage ownership, signed URL expiry, replacement/removal, and privacy using separate accounts. |
| Job board | Public discovery, search, category filtering, sorting, pagination, job detail, posting, and poster-side job management are implemented. Expired listings can be reopened. | Test every lifecycle transition and ensure closed/expired/hidden jobs cannot accept applications. |
| Applications | Apply flow, work samples, external links, received/sent dashboards, status transitions, reporting and pagination are implemented. | Test upload cleanup, withdrawal/reapply constraints, concurrent actions, hidden application behavior, and all status changes. |
| External contact exchange | No contact directory, saved contact methods, mutual requests, approvals or expiry timers. Users can voluntarily exchange details in their existing VUDesk conversations. | Verify messaging remains available from application workflows and blocking/reporting still protect users. |
| Messaging | Shared inbox, realtime updates, read state, replies, edit/delete, typing indicators, blocking, and message/account reporting are implemented. Message file uploads have been retired. A hidden/deleted participant loses conversation access; the surviving participant retains history read access, but neither side can send new messages. | Test with separate accounts and mobile browsers; verify blocked pairs cannot send while existing conversation visibility follows account/moderation rules. |
| Notifications | In-app notifications and unread navigation counts are implemented. Message notifications are intentionally not placed in the notification dropdown. | Verify each trigger, deduplication, read state and deep links. Email/push delivery is not implemented. |
| Creator portfolios | Image and external-link portfolio items, visibility controls, ordering, edit/delete, and public display are implemented. | Test anonymous access, private bucket policies, signed URL expiry and mobile upload. |
| Commission tools | Creator commission workspace, public service listings, request forms, client decisions and shared conversation routing remain implemented. | This is a legacy/overlapping product surface. Audit with separate creator/client accounts before deciding whether to consolidate it into jobs. |
| Moderation | Report submission, private report queue, target context, content hiding/restoration, account suspensions and audited reinstatement are implemented. Migration 0108 adds an application-participant restriction. | Test with applicant, poster, unrelated account and moderator roles. Verify every target type and suspension edge case. |
| Account deletion | Settings reauthenticates the user; the Edge Function verifies the token and recent authentication, removes scoped personal media, closes jobs, archives commission listings, anonymizes the profile and deletes the Auth identity. | Must be tested with a disposable account containing all three media types and shared history. This is a multi-step process and earlier successful steps are not rolled back if a later step fails. |
| Billing | VUDesk payment processing, subscriptions and billing UI are not implemented. Creator/client work payments remain outside VUDesk. | Define VUDesk revenue model and entitlements before building billing. Do not reintroduce client/creator payment tracking. |

## Database and product clean-up

The repository currently contains migrations `0001` through `0117`. The user has confirmed applying migrations through `0114` successfully; migrations `0115` through `0117` are new and remain pending application confirmation. The expiry cron job is active and has returned a successful run. Repository presence alone is not proof of live schema state; the user's confirmation is the source for applied status.

Recent product clean-up migrations:
- `0100`: removed saved jobs and the job-type column.
- `0101` and `0102`: added indexes for contact-request/application lookups.
- `0103`: removed unused application availability date.
- `0104`: removed an obsolete message-image upload policy.
- `0105`: removed creator/client commission payment tracking.
- `0106`: removed the `awaiting_payment` commission status.
- `0107`: corrected the commission reopen function description.
- `0108`: restricts application reports to the applicant or job poster.
- `0109`: enables `pg_cron` and schedules expiry processing every five minutes through a private database wrapper that supplies the service-role claim only inside the trusted scheduled task.
- `0110`: cancels pending contact requests when an application is declined or withdrawn, and persists lazy expiry when a recipient responds after the deadline.
- `0111`: removes personal portfolio/work-sample metadata, closes active applications and commissions, cancels pending requests, and disconnects accepted contact sharing when an account is deleted.
- `0112`: preserves read access to shared conversation history for the surviving participant while preventing new messages when the other account is hidden/deleted or the pair is blocked.
- `0113`: preserves reported profile identity for moderation context after Auth deletion, keeps the Auth-linked suspension target null, and adds an audited content-restoration action.
- `0114`: retires mutual contact sharing, removes contact-method/request tables and related notifications, changes **Interested** to the application `awaiting_response` status, and preserves job-expiry processing.
- `0115`–`0117`: add forward-only application decisions and closed-job history access, paginate moderation reports, and renew expired listings reopened before the expiry worker runs.

Do not edit already-applied migrations. Use new forward migrations for future database changes.

## Current release verification state

- The last user-confirmed Cloudflare Pages build passed for commit `c848c2b`, which includes the contact-sharing retirement and conversation-startup follow-up. A fresh build is required for later changes.
- Migrations `0108` through `0114` were confirmed applied successfully by the user.
- The `vudesk-expiration-processing` pg_cron job was verified active on `*/5 * * * *`; its run history returned `succeeded`.
- The previously confirmed Cloudflare Pages build covered the contact-sharing retirement, application reporting, account-deletion handling, conversation access, moderation restoration, shared themed dropdowns, scroll locking, browser-dialog removal, and dependency cleanup.
- No automated test suite or test script is currently configured. The production build runs TypeScript checking followed by Vite.
- Source inspection cannot verify deployed environment variables, Edge Function deployment/secrets, live RLS behavior, or real-world user flows.

## Remaining work, in priority order

1. Test authentication, profile editing, job posting, applications, direct messaging, blocking and reporting with at least two ordinary accounts.
2. Test moderator access and each moderation action with a separate moderator account.
3. Test account deletion using a disposable account with profile, portfolio and application media plus shared conversations and reports.
4. Test the entire site on a mobile browser and desktop, then fix responsive and interaction defects.
5. Decide whether the legacy commission workspace/marketplace remains separate, is simplified, or is folded into the job board.
6. Only after the core workflows are reliable, define VUDesk's own revenue model and implement billing if needed.

## Completion standard

A feature is not complete merely because its page renders or its migration exists. It is complete when the UI is connected to persistent data, server-side ownership and access rules are enforced, loading/empty/error states are handled, important state transitions work, and a realistic end-to-end test has been completed.


## Follow-up source audit — 2026-12-14

The following areas were reviewed after migration 0114: job creation/editing/expiry/reopening, application submission and decisions, messaging, profile and portfolio media, moderation/reporting, authentication, account deletion, and the remaining commission surfaces.

### Changes made

- Added an applicant-side **Withdraw application** action for submitted, viewed, shortlisted, and awaiting-response applications. It requires an explicit second click, updates only the signed-in applicant's own application, and reflects the withdrawn status in the Sent list. This uses the existing database transition guard and unique-index reapplication rule; no migration was needed.
- The change is committed in `10264ad`. Cloudflare build verification is pending.

### Findings and limitations

- **Signed media URLs expire:** profile avatars, portfolio images, and application work-sample images use one-hour signed URLs. The app now refreshes the relevant avatar, portfolio, and application media URLs when a tab becomes visible again. This is a recovery strategy, not a guarantee for images left visible in a continuously open tab beyond the URL lifetime.
- **Application report context is limited:** moderators receive the application introduction and related metadata, but not the submitted work-sample images or external links. Do not broaden moderator access to private media without explicitly reviewing the privacy model.
- **Legacy commission surfaces remain:** the commission marketplace and workspace are still present alongside the job board. This is a product-scope decision, not a source-code defect; decide whether they remain, are simplified, or are removed before public launch.
- **No automated test suite is configured.** Source inspection and a successful Vite build do not prove RLS, storage policies, realtime behavior, cron execution, or multi-account workflows in production.
- **Message history and moderation reports were capped at 200 records.** The client now supports loading older messages, and the moderator report RPC/UI now paginate in stable 200-report pages. These changes require a fresh build and migration 0116 in the live database.
- **Account deletion remains multi-step and non-transactional.** It is designed to be retryable, but it still requires a disposable-account end-to-end test covering all personal media buckets and retained shared history.
- **Moderation and reporting require role-separated testing.** The source includes moderator-only RPC checks and database-side report evidence capture, but the live moderator allowlist and deployed SQL state cannot be verified from repository inspection alone.

### Job and application lifecycle review

- Job inserts are server-triggered to set the 30-day expiry. Edits preserve the current expiry; reopening an expired listing renews it for 30 days.
- Application inserts require a currently open, unexpired job, a different applicant from the poster, a complete public identity profile, and a confirmed email.
- A partial unique index prevents multiple non-withdrawn applications by the same applicant to the same job. Declined applications continue to block reapplication; withdrawn applications do not.
- Poster decisions are constrained by the database transition guard. Applicants can withdraw before the discussion is closed.
- The Sent applications UI previously lacked the withdrawal action even though the database supported it. The new UI action closes that gap.


## Follow-up fixes — 2026-12-14

The repository now includes additional source changes after the earlier audit:

- `0115_application_lifecycle_and_history_access.sql`: adds forward-only poster application transitions and an authenticated, narrowly scoped SELECT policy for applicants to view only visible jobs they applied to, including closed/expired listings. The policy excludes hidden jobs and hidden/deleted applicant or poster profiles.
- `0116_paginate_moderation_report_queue.sql`: replaces the one-page moderator queue RPC with a moderator-only, stable offset-paginated RPC.
- `0117_renew_expired_listings_on_reopen.sql`: renews a listing for 30 days when it is reopened after its expiry timestamp, even if the five-minute worker has not yet marked a paused/closed listing as expired.
- `ApplicationsDashboard.tsx`: status updates now compare the expected prior status before writing; stale updates trigger a refresh instead of overwriting newer decisions. The Sent list's historical job details use the new policy.
- `MessagingInbox.tsx`: older messages can be fetched in additional 200-message pages, with a stable timestamp/ID cursor and scroll-position preservation.
- `ModerationDashboard.tsx`: moderator reports now page through the full queue rather than stopping at 200.
- `App.tsx`, `PortfolioManager.tsx`, and `ApplicationsDashboard.tsx`: visible-tab refreshes renew private avatar, portfolio, and application-media URLs.

These changes are committed to the default branch, but migrations 0115 through 0117 have not yet been confirmed applied and the Cloudflare build has not yet been confirmed. Do not mark these fixes production-verified until both database migrations succeed and the latest deployment builds.

## Follow-up audit — 2026-12-15

### Repository state reviewed

- Reviewed the default branch `main` at commit `0e07f359325358dc342406f08b7ef6100e856042` before documentation updates.
- The repository contains migrations `0001` through `0120`.
- The source tree contains the React application, job/application dashboards, messaging, creator portfolio, moderation, commission surfaces, Supabase migrations, and the account-deletion Edge Function.
- No GitHub Actions workflow or configured automated test script was present in the inspected repository. The package scripts expose `build`, `dev`, and `preview` only.
- Repository inspection does not establish that the live Supabase database has applied the newest migrations, that the Edge Function and its secrets are deployed, or that Cloudflare has successfully built the latest commit.

### Changes since the previous audit

- `0118_retire_empty_message_media_bucket.sql`: removes obsolete storage policies for message-image attachments. It intentionally does not delete Supabase storage metadata directly.
- `0119_retire_message_attachments.sql`: replaces the message-content trigger with text-only validation and removes the retired attachment RPC/table.
- `0120_remove_retired_block_contact_cleanup.sql`: removes the old user-block trigger/function that referenced contact-sharing tables retired in migration 0114.
- The README feature list was corrected: mutual contact requests are retired; users voluntarily share external contact details inside existing conversations.

### Release blockers that cannot be proven from repository access

1. **Database migration parity:** migrations 0115–0120 must be confirmed applied in order in the production Supabase project. Repository files are not evidence of live schema state. Do not edit already-applied migrations; add forward-only migrations for future schema changes.
2. **Latest production build:** the previously documented successful Cloudflare build predates the latest source/migration changes. A new deployment build must pass before release.
3. **End-to-end workflows:** authentication, job posting/editing/reopening, applications and withdrawal/decisions, messaging, blocking, reports, moderator actions, private media access, and account deletion require separate ordinary-user and moderator accounts to test properly.
4. **Account deletion:** use a disposable account containing profile media, portfolio media, application work samples, active jobs/applications, commission records, messages, and reports. Verify both the deleted account's cleanup and the surviving participant's retained history. The Edge Function is multi-step and not transactionally rolled back if a later operation fails.
5. **Security and privacy:** verify RLS and Storage policies against the live database with anonymous, unrelated authenticated, participant, owner, and moderator identities. Source inspection cannot substitute for these tests.
6. **Mobile verification:** test the complete user journeys in a real mobile browser, including uploads, modal scrolling, navigation, messaging, and signed-media URL refresh.

### Product-scope note

The job board is the primary product direction. Legacy commission workspace and commission marketplace/request code still exists in the application and database. It has not been silently deleted during this audit because removal would affect existing data and user-facing routes. Before public launch, decide whether these legacy surfaces remain available or are formally retired. Do not reintroduce client/creator payment tracking; VUDesk does not process work payments.

### Current conclusion

The source repository is feature-rich, but it is **not possible to certify production readiness from GitHub source access alone**. The next release gate is to confirm migrations 0115–0120 in Supabase, obtain a successful fresh Cloudflare build, and complete role-separated end-to-end tests. Do not label these checks complete until their actual results are recorded.
