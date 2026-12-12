# VUDesk account-deletion dependency audit

Status: staged implementation. The request queue and profile tombstones exist; migration 0056 moves shared-history identity references to durable profiles. Account deletion is not enabled yet.

## Why direct Auth deletion is unsafe

The current schema contains cascading relationships from `auth.users` and `public.profiles` into both private account data and shared product records. Calling Supabase Auth Admin `deleteUser` before changing those relationships can remove records belonging to other participants.

## Confirmed dependency map

| Source | Dependent data | Current relationship / risk |
|---|---|---|
| `auth.users` | `profiles` | Migration 0055 removes the direct cascade and adds a private tombstone marker. This is not yet applied until the project owner runs it. |
| `profiles` | `jobs` | `jobs.poster_id` cascades; job posts and their application history can disappear. |
| `profiles` | `job_applications` | `applicant_id` cascades; a creator's application and associated history can disappear. |
| `job_applications` | links, status events, application media | These rows cascade with the application. |
| `profiles` | portfolio items, commissions, commission listings, commission requests | Creator/profile deletion can remove work history and requests involving another participant. |
| `commissions` | `commission_payments` | Payment rows cascade from the commission. Client-side delete restrictions do not prevent a parent cascade. |
| `auth.users` | conversations | Migration 0056 moves participant and creator references to durable profiles, so Auth deletion no longer removes the conversation. |
| `conversations` | messages and application links | Messages and conversation/application links cascade with the conversation. |
| `auth.users` | conversation message sender and conversation-link creator | Migration 0056 moves sender and link-creator references to durable profiles, preserving attribution through anonymization. |
| `auth.users` | contact methods, contact requests, blocks, saved jobs, private user data | These are account-owned and generally suitable for removal, subject to shared-request handling. |
| `auth.users` | reports and moderator assignments | Migration 0056 moves reporter references to durable profiles; moderator membership still ends when its Auth identity is deleted, while moderator action references already null. |
| `commission_listings` | commission requests | Listing deletion cascades into requests; accepted work may also have a separate commission record. |

## Required deletion design

1. Authenticate the requesting user with their access token. Never accept a user ID from the browser as the identity to delete.
2. Claim one active request atomically and make processing idempotent.
3. Remove or anonymize account-only personal data, including DOB, contact methods, saved items, blocks, profile media, portfolio media and application uploads where appropriate.
4. Preserve shared records. Before Auth deletion, change the relevant foreign-key model so deleting one participant cannot delete another participant's conversation, application, commission request or payment history.
5. Keep moderation/audit evidence according to a defined retention policy, while removing direct personal identifiers where possible.
6. Remove storage objects using server-side credentials only. Never expose the Supabase service-role key to the browser.
7. Delete the Auth identity only after all preservation and cleanup steps have succeeded. Record a terminal request status without storing unnecessary personal data.

## Schema changes that must be designed and tested

- Migration 0055 decouples `profiles.id` from `auth.users` and blocks public visibility/client updates for rows marked `account_deleted_at`. The trusted processor still needs to anonymize the row and set this marker.
- Migration 0056 moves conversation participants, message senders and link creators to durable profile references. Auth deletion preserves conversation rows and sender joins; profile purge remains a separate operation.
- Migration 0056 moves contact-request participants and report reporters to durable profile references. Contact requests and reports survive Auth deletion; private contact methods remain Auth-owned and can be removed.
- Profile-owned job and commission records need a deliberate policy: preserve with an anonymized owner, or remove only when no other party's history is affected.
- Storage object path conventions and all relevant buckets must be verified before cleanup code is written.

## Current implementation boundary

Migration `0054_account_deletion_requests.sql` provides a private request queue and request/cancel RPCs. Migration `0055_account_deletion_profile_tombstones.sql` adds profile tombstones. Migration `0056_preserve_shared_history_on_auth_deletion.sql` moves shared conversation, contact-request and report identity references to durable profiles. Neither migration executes deletion. Storage paths/buckets still need verification. No destructive processor is deployed.

## Trusted processor implementation

The first server-side processor is committed at
`supabase/functions/process-account-deletion/index.ts`. It is not deployed or
scheduled automatically by a GitHub commit. It requires these Edge Function
secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to the browser)
- `ACCOUNT_DELETION_PROCESSOR_SECRET` (a separate long random secret)

The processor claims one requested/reviewing queue row, removes only the
account-owned prefixes from `profile-media`, `portfolio-media`, and
`application-media`, closes the user's jobs, archives their public commission
listings, anonymizes and tombstones the profile, then deletes the Auth user.
It deliberately does not delete shared message history or the legacy
`message-media` bucket. Historical commissions, payments, applications,
reports and contact-request records are retained where their schema permits.

The function currently has no scheduler. It must be deployed and invoked only
by a trusted operator/scheduler using the separate processor secret. Do not
expose this secret in VUDesk frontend code. Before enabling user-facing account
deletion, validate the function against a disposable test account with:
- a profile avatar,
- at least one portfolio image,
- at least one application work image,
- an open job and published commission listing,
- a conversation with another account,
- a report submitted by the account,
- a commission with payment history.

Confirm that the other participant retains their conversation, that report and
commission history remain available, and that no shared storage is removed.
The function is not considered production-ready until that end-to-end test and
the failure/retry path have been verified.

