-- 0060_immediate_account_deletion.sql
-- VUDesk now deletes accounts synchronously through the authenticated
-- process-account-deletion Edge Function. There is no approval/request queue.

drop function if exists public.get_my_account_deletion_request();
drop function if exists public.cancel_account_deletion_request(uuid);
drop function if exists public.request_account_deletion();

drop table if exists public.account_deletion_requests;

