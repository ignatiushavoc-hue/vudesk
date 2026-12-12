# Account deletion operations (operator-only)

Do not enable the VUDesk account-deletion UI until the disposable-account test matrix in `account-deletion-audit.md` passes.

## 1. Configure secrets

In Supabase Dashboard, open the VUDesk project → Edge Functions → Secrets. Add:

- `SUPABASE_URL`: the project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: the project's service-role key.
- `ACCOUNT_DELETION_PROCESSOR_SECRET`: generate a separate high-entropy secret (at least 32 random bytes).

Never put either secret in VUDesk frontend code, GitHub, a browser, or a public issue. Do not reuse the service-role key as the processor secret.

## 2. Deploy the function

Deploy `supabase/functions/process-account-deletion/index.ts` as an Edge Function named exactly `process-account-deletion`.

The repository contains `supabase/config.toml` with `verify_jwt = false` for this function only. This is intentional: the function authenticates its own bearer secret. Ensure this setting is applied during deployment. If deploying from the Dashboard editor, configure the function's JWT verification setting to disabled; the function's own secret check must remain in place.

Do not create a public frontend call or expose the processor secret. Do not schedule it yet.

## 3. Process one request manually

Only a trusted operator or private server may invoke the function. Send one POST request to:

`https://<PROJECT_REF>.supabase.co/functions/v1/process-account-deletion`

Headers:

`Authorization: Bearer <ACCOUNT_DELETION_PROCESSOR_SECRET>`
`Content-Type: application/json`

JSON body:

```json
{ "requestId": "<EXACT_ACCOUNT_DELETION_REQUEST_UUID>" }
```

The processor only claims the exact request ID supplied, and only while its status is `requested` or `reviewing` and its Auth user still exists. It never automatically selects another user's oldest queued request. A response with `processed: false` means that exact request was not available to claim. A successful response reports `status: completed`.

Never paste the secret into chat, browser devtools, frontend source, or client-side network code.

## 4. Inspect a failed request before recovery

Use the Supabase SQL editor as a trusted project operator:

```sql
select id, user_id, status, requested_at, processed_at, failure_code
from public.account_deletion_requests
order by requested_at desc
limit 20;
```

Do not blindly retry. First establish whether the Auth user still exists and whether the profile is already tombstoned.

### Requeue only when Auth deletion did not happen

A worker crash can leave a row in `processing` because there is deliberately no automatic timeout/retry. After confirming the Auth user still exists, the profile is present, and the previous invocation is no longer running, inspect the partial cleanup and fix the cause. Then requeue that exact request. This applies to `failed` rows and stale `processing` rows only after those checks:

```sql
update public.account_deletion_requests
set status = 'requested',
    processed_at = null,
    failure_code = null
where id = '<REQUEST_UUID>'
  and user_id = '<AUTH_USER_UUID>'
  and status in ('failed', 'processing');
```

The update must affect exactly one row. If it affects zero or more than one, stop and investigate. Do not requeue a request whose Auth user has already been deleted or while a previous invocation may still be running. Cleanup is designed to be repeatable, but inspect the account's storage and profile state before retrying.

### Reconcile when Auth deletion succeeded but final status update failed

If the Auth user no longer exists, the request has `user_id IS NULL`, and you have verified that its profile is tombstoned and Auth deletion succeeded, mark that exact request completed:

```sql
update public.account_deletion_requests
set status = 'completed',
    processed_at = coalesce(processed_at, now()),
    failure_code = null
where id = '<REQUEST_UUID>'
  and user_id is null
  and status = 'processing';
```

Only do this after independently verifying Auth deletion. Never requeue this row.

## 5. Required disposable-account test

Before enabling deletion for users, create a disposable account containing:
- a profile avatar, portfolio image and application work image;
- an open job and published commission listing;
- a conversation with a second account;
- a report submitted by the disposable account;
- a commission with payment history.

After processing, verify:
- the Auth identity is deleted and the profile is anonymized/hidden;
- user-owned media is removed from the three scoped buckets;
- the job is closed and commission listing archived;
- the other participant can still access the conversation and its messages;
- report, commission and payment history remain;
- no other user's media or shared message storage was removed.

Also test a controlled failure before Auth deletion and the documented recovery path. Do not run this test against a real user's account.
