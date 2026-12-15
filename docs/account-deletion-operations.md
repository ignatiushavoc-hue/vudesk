# Account deletion operations

## Deployment

Deploy `supabase/functions/process-account-deletion/index.ts` as an Edge Function named exactly `process-account-deletion`.

The function requires these Supabase Edge Function environment variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` — server-side only; never expose it to the browser.

The function's service-role client is used only inside the Edge Function. Do not add the service-role key to frontend environment variables or client code.

The repository's `supabase/config.toml` sets `verify_jwt = false` for this function only. This is intentional: the function validates the incoming Supabase access token itself with `auth.getUser(token)`, then checks that `auth_time` is no more than five minutes old. Preserve these checks if changing the gateway configuration.

## User flow

The Settings UI asks the user to re-enter their current password, reauthenticates with Supabase Auth, then invokes the function with the authenticated session. The function does not accept a request ID or a user ID from the browser. It derives the target identity from the verified access token.

No scheduler, operator queue, or separate deletion secret is part of the current flow.

## Required disposable-account test

Before relying on this feature in production, create a disposable account containing:
- a profile avatar, portfolio image, and application work image;
- an open job and published commission listing;
- a conversation with a second account;
- a report involving the disposable account.

After deletion, verify:
- the Auth identity is deleted and the profile is anonymized and hidden;
- the user's files are removed from the three scoped storage buckets;
- the job is closed and commission listing archived;
- the other participant can still access the conversation and messages;
- reports and shared project/application history remain intact;
- no other user's media or shared records are removed.

Deletion performs multiple operations and cannot roll back earlier successful steps if a later step fails. Test controlled failures and confirm the returned error is actionable. Never test against a real user's account.
