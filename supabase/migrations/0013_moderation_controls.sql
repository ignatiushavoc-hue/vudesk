-- VUDesk moderator actions and content controls.
-- Only allowlisted moderators can resolve reports or hide reported content.
-- Requires migrations 0001-0012.

begin;

alter table public.jobs
  add column if not exists moderation_hidden boolean not null default false;

alter table public.profiles
  add column if not exists moderation_hidden boolean not null default false;

alter table public.job_applications
  add column if not exists moderation_hidden boolean not null default false;

-- Public listings and profiles disappear from discovery when hidden.
drop policy if exists "Anyone can browse open jobs" on public.jobs;
create policy "Anyone can browse open jobs"
  on public.jobs
  for select
  to anon, authenticated
  using (
    status = 'open'
    and expires_at > now()
    and moderation_hidden = false
  );

drop policy if exists "Anyone can view references for public open jobs" on public.job_references;
create policy "Anyone can view references for public open jobs"
  on public.job_references
  for select
  to anon, authenticated
  using (
    exists (
      select 1
        from public.jobs j
       where j.id = job_references.job_id
         and j.status = 'open'
         and j.expires_at > now()
         and j.moderation_hidden = false
    )
  );

drop policy if exists "Public profiles and account owners can view profiles" on public.profiles;
create policy "Public profiles and account owners can view profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (
    id = (select auth.uid())
    or (profile_visibility = 'public' and moderation_hidden = false)
  );

-- Hidden applications remain visible to their two participants, but no longer
-- appear in ordinary applicant/poster workflows once a moderator hides them.
drop policy if exists "Applicants and job posters can view applications" on public.job_applications;
create policy "Applicants and job posters can view applications"
  on public.job_applications
  for select
  to authenticated
  using (
    (applicant_id = (select auth.uid())
      or exists (
        select 1
          from public.jobs j
         where j.id = job_applications.job_id
           and j.poster_id = (select auth.uid())
      ))
    and moderation_hidden = false
  );

-- The report target must still exist, but its details remain private to participants.
create or replace function public.resolve_vudesk_report(
  p_report_id uuid,
  p_status text,
  p_moderator_notes text default null,
  p_action text default 'none',
  p_suspend_days integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_report public.reports%rowtype;
  v_actor uuid := auth.uid();
  v_action_target_type text;
  v_action_target_id uuid;
begin
  if v_actor is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  if p_status not in ('reviewing', 'actioned', 'dismissed') then
    raise exception 'Invalid report status.';
  end if;

  if p_action not in ('none', 'hide_content', 'suspend_user') then
    raise exception 'Invalid moderation action.';
  end if;

  if p_moderator_notes is not null and char_length(p_moderator_notes) > 2000 then
    raise exception 'Moderator notes are too long.';
  end if;

  select *
    into v_report
    from public.reports r
   where r.id = p_report_id
   for update;

  if not found then
    raise exception 'Report not found.';
  end if;

  if v_report.status in ('actioned', 'dismissed') then
    raise exception 'This report has already been resolved.';
  end if;

  if p_action = 'hide_content' then
    if v_report.target_type = 'job' then
      update public.jobs set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'job';
      v_action_target_id := v_report.target_id;
    elsif v_report.target_type = 'profile' then
      update public.profiles set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'profile';
      v_action_target_id := v_report.target_id;
    elsif v_report.target_type = 'application' then
      update public.job_applications set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'application';
      v_action_target_id := v_report.target_id;
    end if;

    if not found then
      raise exception 'The reported content no longer exists.';
    end if;

    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, v_action_target_type, v_action_target_id, 'content_removed', p_moderator_notes);

  elsif p_action = 'suspend_user' then
    if v_report.target_user_id is null then
      raise exception 'This report has no target account to suspend.';
    end if;

    if p_suspend_days is not null and p_suspend_days not between 1 and 365 then
      raise exception 'Suspension duration must be between 1 and 365 days, or null for indefinite.';
    end if;

    insert into public.account_suspensions
      (user_id, reason, expires_at, created_by, report_id)
    values
      (
        v_report.target_user_id,
        coalesce(p_moderator_notes, v_report.reason),
        case when p_suspend_days is null then null else now() + make_interval(days => p_suspend_days) end,
        v_actor,
        v_report.id
      );

    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, 'user', v_report.target_user_id, 'user_suspended', p_moderator_notes);
  end if;

  update public.reports
     set status = p_status,
         moderator_notes = p_moderator_notes
   where id = v_report.id;

  if p_status = 'dismissed' then
    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, v_report.target_type, v_report.target_id, 'report_dismissed', p_moderator_notes);
  end if;
end;
$function$;

-- Account suspensions are private and cannot be managed directly by clients.
create table if not exists public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 2000),
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  report_id uuid references public.reports (id) on delete set null,
  created_at timestamptz not null default now(),
  lifted_at timestamptz,
  lifted_by uuid references auth.users (id) on delete set null
);

create index if not exists account_suspensions_active_user_idx
  on public.account_suspensions (user_id, expires_at)
  where lifted_at is null;

alter table public.account_suspensions enable row level security;
revoke all on table public.account_suspensions from anon, authenticated;

create or replace function public.is_vudesk_account_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.account_suspensions s
     where s.user_id = p_user_id
       and s.lifted_at is null
       and (s.expires_at is null or s.expires_at > now())
  );
$function$;

revoke all on function public.is_vudesk_account_suspended(uuid) from public, anon;
grant execute on function public.is_vudesk_account_suspended(uuid) to authenticated;

create or replace function public.guard_suspended_vudesk_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid;
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if tg_table_name = 'jobs' then
    v_user_id := new.poster_id;
  elsif tg_table_name = 'job_applications' then
    v_user_id := new.applicant_id;
  elsif tg_table_name = 'contact_requests' then
    v_user_id := new.requester_id;
  elsif tg_table_name = 'user_contact_methods' then
    v_user_id := new.user_id;
  end if;

  if v_user_id is not null and public.is_vudesk_account_suspended(v_user_id) then
    raise exception 'This account is currently suspended from VUDesk activity.';
  end if;

  return new;
end;
$function$;

drop trigger if exists jobs_block_suspended_users on public.jobs;
create trigger jobs_block_suspended_users
  before insert on public.jobs
  for each row execute function public.guard_suspended_vudesk_user();

drop trigger if exists applications_block_suspended_users on public.job_applications;
create trigger applications_block_suspended_users
  before insert on public.job_applications
  for each row execute function public.guard_suspended_vudesk_user();

drop trigger if exists contact_requests_block_suspended_users on public.contact_requests;
create trigger contact_requests_block_suspended_users
  before insert on public.contact_requests
  for each row execute function public.guard_suspended_vudesk_user();

drop trigger if exists contact_methods_block_suspended_users on public.user_contact_methods;
create trigger contact_methods_block_suspended_users
  before insert or update on public.user_contact_methods
  for each row execute function public.guard_suspended_vudesk_user();

revoke all on function public.resolve_vudesk_report(uuid, text, text, text, integer) from public, anon;
grant execute on function public.resolve_vudesk_report(uuid, text, text, text, integer) to authenticated;

comment on column public.jobs.moderation_hidden is
  'When true, hides the listing and its references from public browsing without deleting it.';
comment on column public.profiles.moderation_hidden is
  'When true, hides the profile from public discovery while preserving owner access.';
comment on column public.job_applications.moderation_hidden is
  'When true, hides the application from participant-facing queries.';

commit;
