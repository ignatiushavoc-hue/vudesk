-- 0055_account_deletion_profile_tombstones.sql
-- Decouples profile-row lifetime from Auth identity lifetime so shared records
-- that reference profiles can survive an account deletion.
-- This is a preservation prerequisite only; it does not delete accounts.

begin;

alter table public.profiles
  add column if not exists account_deleted_at timestamptz;

-- Remove the profiles -> auth.users cascade. Keep the same UUID as a durable,
-- private tombstone referenced by jobs, applications, commissions and history.
do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select c.conname
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class t on t.oid = c.conrelid
      join pg_catalog.pg_namespace n on n.oid = t.relnamespace
      join pg_catalog.pg_class rt on rt.oid = c.confrelid
      join pg_catalog.pg_namespace rn on rn.oid = rt.relnamespace
     where n.nspname = 'public'
       and t.relname = 'profiles'
       and c.contype = 'f'
       and rn.nspname = 'auth'
       and rt.relname = 'users'
  loop
    execute format(
      'alter table public.profiles drop constraint %I',
      v_constraint.conname
    );
  end loop;
end;
$$;

drop policy if exists "Public profiles and account owners can view profiles"
  on public.profiles;
create policy "Public profiles and account owners can view profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (
    account_deleted_at is null
    and (
      profile_visibility = 'public'
      or id = (select auth.uid())
    )
  );

create or replace function public.guard_deleted_profile_tombstone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.account_deleted_at is not null
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'This profile is permanently closed.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_deleted_tombstone on public.profiles;
create trigger profiles_guard_deleted_tombstone
  before update on public.profiles
  for each row
  execute function public.guard_deleted_profile_tombstone();

revoke all on function public.guard_deleted_profile_tombstone()
  from public, anon, authenticated;

comment on column public.profiles.account_deleted_at is
  'Set only by the trusted account-deletion processor. Marks an anonymized tombstone; public visibility and client updates are disabled while set.';

commit;
