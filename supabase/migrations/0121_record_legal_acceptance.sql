-- Record the exact legal document versions accepted during account creation.
-- The consent event is written by the Auth trigger, not by a client-side insert.

begin;

create table if not exists public.user_legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  terms_version text not null check (terms_version = 'v1'),
  privacy_version text not null check (privacy_version = 'v1'),
  accepted_at timestamptz not null default now(),
  constraint user_legal_acceptances_version_pair_unique
    unique (user_id, terms_version, privacy_version)
);

comment on table public.user_legal_acceptances is
  'Private record of the Terms of Service and Privacy Policy versions a user accepted at signup. Does not replace a valid lawful basis or a clear privacy notice.';

alter table public.user_legal_acceptances enable row level security;
revoke all on table public.user_legal_acceptances from anon, authenticated;
grant select on table public.user_legal_acceptances to authenticated;
grant all on table public.user_legal_acceptances to service_role;

drop policy if exists "Users can view their own legal acceptance records"
  on public.user_legal_acceptances;
create policy "Users can view their own legal acceptance records"
  on public.user_legal_acceptances
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Require the current versions in Auth signup metadata. The trigger creates the
-- immutable record after creating the profile; clients cannot insert/update it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date_of_birth date;
begin
  begin
    v_date_of_birth := nullif(new.raw_user_meta_data ->> 'date_of_birth', '')::date;
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'Enter a valid date of birth.';
  end;

  if v_date_of_birth is null then
    raise exception 'A date of birth is required to create a VUDesk account.';
  end if;

  if v_date_of_birth < date '1900-01-01'
     or (v_date_of_birth + interval '18 years')::date > current_date then
    raise exception 'VUDesk is only available to people aged 18 or older.';
  end if;

  if new.raw_user_meta_data ->> 'accepted_terms_version' is distinct from 'v1'
     or new.raw_user_meta_data ->> 'accepted_privacy_version' is distinct from 'v1' then
    raise exception 'You must accept the current Terms of Service and acknowledge the Privacy Policy to create a VUDesk account.';
  end if;

  insert into public.profiles (id, display_name, imvu_username)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'imvu_username'), '')
  )
  on conflict (id) do nothing;

  insert into public.private_user_data (user_id, date_of_birth)
  values (new.id, v_date_of_birth)
  on conflict (user_id) do nothing;

  insert into public.user_legal_acceptances
    (user_id, terms_version, privacy_version)
  values (new.id, 'v1', 'v1')
  on conflict (user_id, terms_version, privacy_version) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

commit;
