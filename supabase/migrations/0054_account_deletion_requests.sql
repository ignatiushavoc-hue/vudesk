-- 0054_account_deletion_requests.sql
-- Creates a private, non-destructive account-deletion request queue.
-- This migration does NOT delete or anonymise accounts. A trusted server-side
-- processor must be implemented and reviewed before requests can be executed.

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'requested'
    check (status in ('requested', 'reviewing', 'processing', 'completed', 'cancelled', 'failed')),
  requested_at timestamptz not null default now(),
  cancelled_at timestamptz,
  processed_at timestamptz,
  failure_code text,
  constraint account_deletion_requests_cancelled_at_check
    check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint account_deletion_requests_processed_at_check
    check (
      (status in ('completed', 'failed')) = (processed_at is not null)
    )
);

create unique index if not exists account_deletion_requests_one_active_per_user
  on public.account_deletion_requests(user_id)
  where user_id is not null
    and status in ('requested', 'reviewing', 'processing');

create index if not exists account_deletion_requests_status_requested_idx
  on public.account_deletion_requests(status, requested_at);

alter table public.account_deletion_requests enable row level security;

revoke all on table public.account_deletion_requests from anon, authenticated;
grant all on table public.account_deletion_requests to service_role;

create or replace function public.request_account_deletion()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_request_id uuid;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to request account deletion.'
      using errcode = '28000';
  end if;

  if exists (
    select 1
    from public.account_deletion_requests r
    where r.user_id = v_user_id
      and r.status in ('requested', 'reviewing', 'processing')
  ) then
    raise exception 'An account deletion request is already active.'
      using errcode = '23505';
  end if;

  insert into public.account_deletion_requests(user_id)
  values (v_user_id)
  returning id into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.request_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;

create or replace function public.cancel_account_deletion_request(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated integer;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to cancel this request.'
      using errcode = '28000';
  end if;

  update public.account_deletion_requests
  set status = 'cancelled',
      cancelled_at = now()
  where id = p_request_id
    and user_id = v_user_id
    and status in ('requested', 'reviewing');

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.cancel_account_deletion_request(uuid) from public, anon;
grant execute on function public.cancel_account_deletion_request(uuid) to authenticated;

comment on table public.account_deletion_requests is
  'Private queue of account deletion requests. Requests are non-destructive until a separately reviewed trusted server-side processor is deployed.';
comment on function public.request_account_deletion() is
  'Creates a private account deletion request for the authenticated user. Does not delete data or the Auth identity.';
comment on function public.cancel_account_deletion_request(uuid) is
  'Cancels the authenticated user''s request while it is requested or under review. Does not affect processing requests.';
