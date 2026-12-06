-- VUDesk reporting and moderation foundation.
-- Admin membership is provisioned manually by a trusted project operator.
-- Reports are private; users cannot change report outcomes or self-assign admin access.
-- Requires migrations 0001-0011.

begin;

create table if not exists public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users (id) on delete set null
);

alter table public.moderators enable row level security;
revoke all on table public.moderators from anon, authenticated;

create or replace function public.is_vudesk_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.moderators m
     where m.user_id = (select auth.uid())
  );
$function$;

revoke all on function public.is_vudesk_moderator() from public, anon;
grant execute on function public.is_vudesk_moderator() to authenticated;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null
    check (target_type in ('job', 'profile', 'application')),
  target_id uuid not null,
  target_user_id uuid references auth.users (id) on delete set null,
  reason text not null
    check (reason in (
      'spam',
      'scam_or_fraud',
      'impersonation',
      'stolen_or_infringing_work',
      'harassment_or_abuse',
      'misleading_listing',
      'prohibited_content',
      'other'
    )),
  details text
    check (details is null or char_length(btrim(details)) <= 2000),
  status text not null default 'pending'
    check (status in ('pending', 'reviewing', 'actioned', 'dismissed')),
  moderator_notes text
    check (moderator_notes is null or char_length(moderator_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists reports_status_created_idx
  on public.reports (status, created_at);
create index if not exists reports_reporter_created_idx
  on public.reports (reporter_id, created_at desc);
create index if not exists reports_target_idx
  on public.reports (target_type, target_id);

alter table public.reports enable row level security;
revoke all on table public.reports from anon, authenticated;
grant select, insert on table public.reports to authenticated;

create or replace function public.prepare_vudesk_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_target_user_id uuid;
  v_target_exists boolean := false;
  v_recent_count integer;
begin
  if auth.uid() is null or new.reporter_id <> auth.uid() then
    raise exception 'You can only submit a report from your own account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(auth.uid()::text, 17)
  );

  select count(*)::integer
    into v_recent_count
    from public.reports r
   where r.reporter_id = auth.uid()
     and r.created_at > now() - interval '24 hours';

  if v_recent_count >= 5 then
    raise exception 'Report limit reached. Try again later.';
  end if;

  if new.target_type = 'job' then
    select j.poster_id
      into v_target_user_id
      from public.jobs j
     where j.id = new.target_id
       and j.status <> 'draft';
    v_target_exists := found;
  elsif new.target_type = 'profile' then
    select p.id
      into v_target_user_id
      from public.profiles p
     where p.id = new.target_id;
    v_target_exists := found;
  elsif new.target_type = 'application' then
    select a.applicant_id
      into v_target_user_id
      from public.job_applications a
     where a.id = new.target_id;
    v_target_exists := found;
  end if;

  if not v_target_exists then
    raise exception 'The item you are trying to report could not be found.';
  end if;

  if v_target_user_id = auth.uid() then
    raise exception 'You cannot report your own content.';
  end if;

  new.target_user_id := v_target_user_id;
  new.status := 'pending';
  new.moderator_notes := null;
  new.resolved_at := null;
  new.created_at := now();
  new.updated_at := now();

  return new;
end;
$function$;

drop trigger if exists reports_prepare on public.reports;
create trigger reports_prepare
  before insert on public.reports
  for each row
  execute function public.prepare_vudesk_report();

drop policy if exists "Reporters and moderators can view reports" on public.reports;
create policy "Reporters and moderators can view reports"
  on public.reports
  for select
  to authenticated
  using (
    reporter_id = (select auth.uid())
    or (select public.is_vudesk_moderator())
  );

drop policy if exists "Users can submit reports" on public.reports;
create policy "Users can submit reports"
  on public.reports
  for insert
  to authenticated
  with check (reporter_id = (select auth.uid()));

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid references auth.users (id) on delete set null,
  report_id uuid references public.reports (id) on delete set null,
  target_type text not null
    check (target_type in ('job', 'profile', 'application', 'user')),
  target_id uuid not null,
  action text not null
    check (action in (
      'report_dismissed',
      'content_removed',
      'content_restored',
      'user_suspended',
      'user_reinstated',
      'warning_issued'
    )),
  notes text
    check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists moderation_actions_target_idx
  on public.moderation_actions (target_type, target_id, created_at desc);

alter table public.moderation_actions enable row level security;
revoke all on table public.moderation_actions from anon, authenticated;

create or replace function public.set_report_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  if new.status in ('actioned', 'dismissed') and old.status is distinct from new.status then
    new.resolved_at := now();
  elsif new.status in ('pending', 'reviewing') then
    new.resolved_at := null;
  end if;
  return new;
end;
$function$;

drop trigger if exists reports_set_updated_at on public.reports;
create trigger reports_set_updated_at
  before update on public.reports
  for each row
  execute function public.set_report_updated_at();

comment on table public.reports is
  'Private user-submitted reports. Only the reporter and provisioned moderators can read report records.';
comment on table public.moderators is
  'Trusted moderator allowlist. Manage only through privileged database administration.';
comment on table public.moderation_actions is
  'Restricted audit trail for moderation decisions. Never expose to public clients.';

commit;
