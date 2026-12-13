# VUDesk implementation audit

Last reviewed: 2026-12-13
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

The repository currently contains migrations `0001` through `0114`. The user has confirmed applying migrations through `0113` successfully; `0114` is the next migration to apply and verify. Repository presence alone is not proof of live schema state; the user's confirmation is the source for applied status.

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
- `0113`: preserves reported profile identity for moderation context after Auth deletion, keeps the Auth-linked suspension target null, and adds an audited content-restoration action.\n- `0114`: retires mutual contact sharing, removes contact-method/request tables and related notifications, changes **Interested** to the application `awaiting_response` status, and preserves job-expiry processing.

Do not edit already-applied migrations. Use new forward migrations for future database changes.

## Current release verification state

- The last user-confirmed Cloudflare Pages build passed before the contact-sharing retirement changes. A fresh build is required after those frontend edits.
- Migrations `0108` through `0113` were confirmed applied successfully by the user. Migration `0114` has been committed but is awaiting application and verification.
- The `vudesk-expiration-processing` pg_cron job was verified active on `*/5 * * * *`; its run history returned `succeeded`.
- The previously confirmed Cloudflare Pages build covered application reporting, account-deletion handling, conversation access, moderation restoration, shared themed dropdowns, scroll locking, browser-dialog removal, and dependency cleanup. The contact-sharing removal changes are not yet covered by a build.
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
