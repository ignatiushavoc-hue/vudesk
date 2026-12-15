-- VUDesk account foundation for the job-board and talent-directory model.
-- Additive migration: preserves existing profile media and legacy commission data.
-- Apply only after migrations 0001-0004 have been applied successfully.

begin;

-- Public profile fields only. Private account data belongs in a separate table.
alter table public.profiles
  add column if not exists profile_visibility text not null default 'public'
    check (profile_visibility in ('public', 'hidden')),
  add column if not exists specialties text[] not null default '{}'::text[],
  add column if not exists services text[] not null default '{}'::text[];

alter table public.profiles
  drop constraint if exists profiles_specialties_limit,
  add constraint profiles_specialties_limit
    check (cardinality(specialties) <= 20),
  drop constraint if exists profiles_services_limit,
  add constraint profiles_services_limit
    check (cardinality(services) <= 20);

create index if not exists profiles_visibility_updated_idx
  on public.profiles (profile_visibility, updated_at desc);

comment on column public.profiles.is_creator is
  'Legacy field retained during the VUDesk product transition; do not use for new authorization.';
comment on column public.profiles.is_client is
  'Legacy field retained during the VUDesk product transition; do not use for new authorization.';
comment on column public.profiles.profile_visibility is
  'Controls public directory/profile visibility. Hidden profiles remain readable by their owner.';
comment on column public.profiles.specialties is
  'Public creator specialties; maximum 20 entries.';
comment on column public.profiles.services is
  'Public services offered; maximum 20 entries.';

-- Replace the old creator-only public profile rule. The profiles table contains
-- public-facing fields only; DOB, email and contact methods must never be added here.
drop policy if exists "Creators and account owners can view profiles" on public.profiles;
drop policy if exists "Public profiles and account owners can view profiles" on public.profiles;
create policy "Public profiles and account owners can view profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (
    profile_visibility = 'public'
    or id = (select auth.uid())
  );

-- Private age and assurance data. A self-reported DOB is not proof of age.
create table if not exists public.private_user_data (
  user_id uuid primary key default auth.uid()
    references auth.users (id) on delete cascade,
  date_of_birth date,
  age_assurance_status text not null default 'not_started'
    check (age_assurance_status in (
      'not_started',
      'pending',
      'passed',
      'failed',
      'review_required'
    )),
  age_assurance_provider text,
  age_assurance_reference text,
  age_assurance_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint private_user_data_dob_not_before_1900
    check (date_of_birth is null or date_of_birth >= date '1900-01-01')
);

comment on table public.private_user_data is
  'Private account data. Never expose this table through public profile or directory queries.';
comment on column public.private_user_data.date_of_birth is
  'Self-reported date of birth; not independent age verification.';
comment on column public.private_user_data.age_assurance_status is
  'Provider-controlled assurance result. Clients may read their own status but cannot write it.';
comment on column public.private_user_data.age_assurance_reference is
  'Private provider reference only; do not store identity-document images here.';

alter table public.private_user_data enable row level security;

revoke all on table public.private_user_data from anon, authenticated;
grant select on table public.private_user_data to authenticated;
grant insert (date_of_birth) on table public.private_user_data to authenticated;
grant update (date_of_birth) on table public.private_user_data to authenticated;

drop policy if exists "Users can read their own private account data" on public.private_user_data;
create policy "Users can read their own private account data"
  on public.private_user_data
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can create their own private account data" on public.private_user_data;
create policy "Users can create their own private account data"
  on public.private_user_data
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own date of birth" on public.private_user_data;
create policy "Users can update their own date of birth"
  on public.private_user_data
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A user may correct their DOB before assurance starts. Once a check is pending
-- or has a result, changing the DOB requires a trusted service-side workflow
-- that also resets/reconciles the assurance result.
create or replace function public.guard_private_user_data_dob()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date_of_birth is not null and new.date_of_birth > current_date then
    raise exception 'Date of birth cannot be in the future.';
  end if;

  if tg_op = 'UPDATE'
     and new.date_of_birth is distinct from old.date_of_birth
     and old.age_assurance_status <> 'not_started'
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Date of birth cannot be changed after age assurance has started.';
  end if;

  return new;
end;
$$;

drop trigger if exists private_user_data_guard_dob on public.private_user_data;
create trigger private_user_data_guard_dob
  before insert or update of date_of_birth
  on public.private_user_data
  for each row
  execute function public.guard_private_user_data_dob();

drop trigger if exists private_user_data_set_updated_at on public.private_user_data;
create trigger private_user_data_set_updated_at
  before update on public.private_user_data
  for each row
  execute function public.set_updated_at();

create index if not exists private_user_data_age_status_idx
  on public.private_user_data (age_assurance_status);

commit;
