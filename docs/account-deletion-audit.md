# VUDesk account-deletion dependency audit

Status: staged implementation. The request queue exists and migration 0055 adds profile tombstones. Account deletion is not enabled yet.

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
| `auth.users` | conversations | Both participant columns and `created_by` currently cascade. |
| `conversations` | messages and application links | Messages and conversation/application links cascade with the conversation. |
| `auth.users` | conversation message sender and conversation-link creator | These identity references currently cascade, risking shared chat history. |
| `auth.users` | contact methods, contact requests, blocks, saved jobs, private user data | These are account-owned and generally suitable for removal, subject to shared-request handling. |
| `auth.users` | reports and moderator assignments | Reporter and moderator relationships need deliberate retention rules; moderation evidence should not be erased accidentally. |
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
- Shared conversation participant and sender references currently cascade. They need nullable/deletion-aware semantics, and all conversation policies, message policies, UI queries and notification triggers must tolerate a deleted participant.
- Contact request and report identity references need explicit nulling/deletion rules.
- Profile-owned job and commission records need a deliberate policy: preserve with an anonymized owner, or remove only when no other party's history is affected.
- Storage object path conventions and all relevant buckets must be verified before cleanup code is written.

## Current implementation boundary

Migration `0054_account_deletion_requests.sql` provides a private request queue and request/cancel RPCs. Migration `0055_account_deletion_profile_tombstones.sql` adds the first preservation prerequisite; it does not execute deletion. Conversation, contact-request and report identity relationships still need deletion-safe treatment. Storage paths/buckets still need verification. No destructive processor is deployed.
