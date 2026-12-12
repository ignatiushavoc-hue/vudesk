# VUDesk account-deletion dependency audit

Status: staged implementation. Migrations 0054–0056 are applied in the project. Migration 0057 was applied successfully; it restores the moderation-aware public profile policy. The request queue, profile tombstones and shared-history foreign-key changes exist. Account deletion is not enabled in the frontend and the processor is not deployed.

## Why direct Auth deletion is unsafe

The schema contains cascading relationships from `auth.users` and `public.profiles` into private account data and shared product records. Deleting Auth before changing those relationships can erase records belonging to other participants.

## Confirmed dependency map

| Source | Dependent data | Deletion handling |
|---|---|---|
| `auth.users` | `profiles` | Migration 0055 removes the direct Auth FK; processor anonymizes and tombstones the profile. Migration 0057 ensures tombstones stay hidden and moderator-hidden profiles remain non-public. |
| `profiles` | jobs and applications | Jobs are closed; application and job history are retained through the tombstoned profile. |
| `profiles` | portfolio items, commissions, commission listings, commission requests | Profile remains as a tombstone; listings are archived; shared history is retained where schema permits. |
| `commissions` | `commission_payments` | Retained because the commission and profile tombstone remain. |
| `auth.users` | conversations, messages, application links | Migration 0056 moves shared identity references to profiles with nullable `ON DELETE SET NULL` references. |
| `auth.users` | contact requests and reports | Migration 0056 moves shared participant/reporter references to profiles. |
| `auth.users` | private contact methods, blocks, saved jobs, private user data, notifications | Account-owned data is expected to cascade on Auth deletion. |
| `auth.users` | moderator membership | Membership ends with the deleted Auth identity; audit references are retained where nullable. |

## Storage path audit

The migrations establish these user-owned buckets and path conventions:

- `profile-media`: public bucket; first path segment is the user's Auth UUID.
- `portfolio-media`: private bucket; first path segment is the profile UUID.
- `application-media`: private bucket; path is `{applicant_id}/{application_id}/...`.

The processor recursively removes only the user's prefix in those three buckets. It does not remove legacy/shared message media. Application media metadata and portfolio item metadata are retained as historical records; their removed image objects are no longer available.

## Trusted processor implementation

The processor is committed at `supabase/functions/process-account-deletion/index.ts`. It claims one requested/reviewing request, removes user-owned storage objects, closes jobs, archives commission listings, anonymizes the profile (including clearing the legacy banner URL), then deletes the Auth identity. It retains shared conversations, reports, contact requests, commissions, payments and application history where the schema permits.

`supabase/config.toml` disables Supabase's built-in JWT gateway check for this one function only. The function performs its own high-entropy bearer-secret check. This is required because the processor secret is not a Supabase user JWT.

Required Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — server-side only; never expose to the browser.
- `ACCOUNT_DELETION_PROCESSOR_SECRET` — a separate long random secret.

Migration 0057 restores the moderation-hidden predicate that migration 0055 accidentally omitted when replacing the public profile policy. Apply 0057 before proceeding.

The processor has no scheduler and is not deployed automatically by GitHub. Deployment and invocation steps belong in `docs/account-deletion-operations.md`.

## Safety boundary

- No user-facing delete button or automatic scheduler is enabled.
- Failed requests are not automatically retried. A trusted operator must inspect the failure and explicitly requeue only when Auth deletion has not already succeeded.
- If Auth deletion succeeds but the final request-status update fails, the request has a null `user_id` and must be reconciled to completed manually. Do not requeue it.
- The processor must be tested against a disposable account before production use, including storage, job/listing closure, conversation survival, report retention, commission/payment history and failure/recovery cases.
