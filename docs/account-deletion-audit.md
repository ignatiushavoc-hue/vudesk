# VUDesk account-deletion audit

Status: immediate self-service deletion is implemented in the frontend and backed by the `process-account-deletion` Edge Function. The function must be deployed and its behavior verified in the Supabase project before relying on it in production.

## Current flow

1. The signed-in user enters their current password in Settings.
2. The frontend reauthenticates with Supabase Auth.
3. The frontend invokes `process-account-deletion` using the authenticated session.
4. The function validates the bearer token with Supabase Auth and requires a recent authentication time (within five minutes).
5. It removes the user's own files from `profile-media`, `portfolio-media`, and `application-media`.
6. It closes the user's open jobs, archives their commission listings, anonymizes and hides their profile, then deletes their Supabase Auth identity.

The function derives the user ID from the verified token. It accepts no user ID, request ID, or shared deletion secret from the browser. Supabase's built-in JWT gateway verification is disabled for this function in `supabase/config.toml` because the function performs its own token validation with `auth.getUser(token)` and recent-authentication check with `auth.getClaims(token)`.

## Data retention

- The profile row is retained as a hidden tombstone so shared records can preserve their participant relationships.
- Public jobs are closed and creator commission listings are archived.
- Shared conversations, messages, reports, commissions, and application history are not intentionally deleted by the function. Mutual contact-request records and saved contact methods were retired separately in migration `0114`.
- Personal media in the three user-owned storage prefixes is removed.
- Portfolio items and application work-sample metadata are deleted; application records, status history, shared commissions, reports and conversations remain.
- Active applications involving the deleted account are closed as withdrawn (if the applicant deleted) or declined (if the job poster deleted). Active shared commissions are cancelled.
- The legacy account-deletion request queue was retired by migration 0060. Migrations 0054–0059 remain in history; migration 0060 drops the queue and its request RPCs.

Creator/client payment logging was removed separately in migration 0105. There is no commission payment ledger in the current design.

## Important failure boundary

Deletion is a multi-step operation, not a single database transaction. If a storage, database, or Auth operation fails, earlier cleanup steps may already have completed. In particular, if profile anonymization succeeds but Auth deletion fails, the user may need operator assistance before retrying. The function returns an error and logs the failure; it does not automatically roll back completed steps.

Before production use, test the full flow with a disposable account containing profile media, portfolio media, application media, an open job, a commission listing, and shared conversation/report history. Confirm that only the target user's personal media is removed and shared records remain accessible to the other participant.
