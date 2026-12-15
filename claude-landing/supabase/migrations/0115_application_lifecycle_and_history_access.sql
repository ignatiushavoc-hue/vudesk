-- Enforce forward-only application decisions and preserve an applicant's
-- access to the specific job they applied to after it closes or expires.
begin;

create or replace function public.guard_job_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_poster_id uuid;
  v_email_confirmed_at timestamptz;
  v_display_name text;
  v_imvu_username text;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'submitted' then
      raise exception 'New applications must start as submitted.';
    end if;

    if auth.uid() is not null and auth.uid() <> new.applicant_id then
      raise exception 'You can only apply using your own account.';
    end if;

    select j.poster_id
      into v_poster_id
      from public.jobs j
     where j.id = new.job_id
       and j.status = 'open'
       and j.expires_at > now()
       and j.moderation_hidden = false;

    if not found then
      raise exception 'This job is not currently accepting applications.';
    end if;

    if v_poster_id = new.applicant_id then
      raise exception 'You cannot apply to your own job.';
    end if;

    select p.display_name, p.imvu_username
      into v_display_name, v_imvu_username
      from public.profiles p
     where p.id = new.applicant_id
       and p.moderation_hidden = false
       and p.account_deleted_at is null;

    if nullif(btrim(v_display_name), '') is null
       or nullif(btrim(v_imvu_username), '') is null then
      raise exception 'Complete your display name and IMVU username before applying.';
    end if;

    select u.email_confirmed_at
      into v_email_confirmed_at
      from auth.users u
     where u.id = new.applicant_id;

    if v_email_confirmed_at is null then
      raise exception 'Confirm your email address before applying.';
    end if;

    new.id := coalesce(new.id, gen_random_uuid());
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if (to_jsonb(new) - 'status' - 'updated_at')
     is distinct from
     (to_jsonb(old) - 'status' - 'updated_at') then
    raise exception 'Submitted application details cannot be edited.';
  end if;

  if new.status = old.status then
    new.updated_at := old.updated_at;
    return new;
  end if;

  if auth.uid() is null or auth.role() = 'service_role' then
    new.updated_at := now();
    return new;
  end if;

  if auth.uid() = old.applicant_id then
    if new.status <> 'withdrawn'
       or old.status not in ('submitted', 'viewed', 'shortlisted', 'awaiting_response') then
      raise exception 'Applicants may only withdraw an application before discussion is closed.';
    end if;
  else
    select j.poster_id
      into v_poster_id
      from public.jobs j
     where j.id = old.job_id;

    if auth.uid() <> v_poster_id then
      raise exception 'Only the applicant or job poster may update this application.';
    end if;

    if not (
      (old.status = 'submitted' and new.status in ('viewed', 'shortlisted', 'awaiting_response', 'declined'))
      or (old.status = 'viewed' and new.status in ('shortlisted', 'awaiting_response', 'declined'))
      or (old.status = 'shortlisted' and new.status in ('awaiting_response', 'declined'))
      or (old.status = 'awaiting_response' and new.status = 'declined')
    ) then
      raise exception 'That application status change is not allowed. Decisions cannot be moved backwards.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

-- SECURITY DEFINER avoids recursive jobs -> applications -> jobs RLS checks.
-- Only a visible, undeleted applicant can read a visible, undeleted job they
-- actually applied to. The policy does not expose other closed jobs.
create or replace function public.vudesk_applicant_can_view_job(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.job_applications a
      join public.jobs j on j.id = a.job_id
      join public.profiles applicant on applicant.id = auth.uid()
      join public.profiles poster on poster.id = j.poster_id
     where a.job_id = p_job_id
       and a.applicant_id = auth.uid()
       and a.moderation_hidden = false
       and j.moderation_hidden = false
       and applicant.moderation_hidden = false
       and applicant.account_deleted_at is null
       and poster.moderation_hidden = false
       and poster.account_deleted_at is null
  );
$function$;

revoke all on function public.vudesk_applicant_can_view_job(uuid)
  from public, anon;
grant execute on function public.vudesk_applicant_can_view_job(uuid)
  to authenticated;

drop policy if exists "Applicants can view jobs they applied to" on public.jobs;
create policy "Applicants can view jobs they applied to"
  on public.jobs
  for select
  to authenticated
  using (public.vudesk_applicant_can_view_job(id));

comment on function public.vudesk_applicant_can_view_job(uuid) is
  'Allows an active, visible applicant to view only the visible job listing they applied to, including after closure or expiry.';

commit;
