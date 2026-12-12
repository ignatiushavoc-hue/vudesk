-- 0059_account_deletion_request_status_rpc.sql
-- Lets an authenticated user view only their own active deletion request.

create or replace function public.get_my_account_deletion_request()
returns table (
  id uuid,
  status text,
  requested_at timestamptz,
  cancelled_at timestamptz,
  processed_at timestamptz
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    r.id,
    r.status,
    r.requested_at,
    r.cancelled_at,
    r.processed_at
  from public.account_deletion_requests r
  where r.user_id = auth.uid()
    and r.status in ('requested', 'reviewing', 'processing')
  order by r.requested_at desc
  limit 1;
$$;

revoke all on function public.get_my_account_deletion_request() from public, anon;
grant execute on function public.get_my_account_deletion_request() to authenticated;

comment on function public.get_my_account_deletion_request() is
  'Returns the authenticated user''s own active account deletion request, if one exists.';
