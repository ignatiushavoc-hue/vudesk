-- Ensure the SECURITY DEFINER application guard cannot accept applications
-- for jobs hidden by moderation. Public RLS already hides these jobs, but
-- direct inserts with a known job UUID must be rejected too.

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
     where p.id = new.applicant_id;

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
    if new.status = 'connected' then
      if not exists (
        select 1
          from public.contact_requests cr
         where cr.application_id = old.id
           and cr.recipient_id = old.applicant_id
           and cr.status = 'accepted'
           and cr.disconnected_at is null
      ) then
        raise exception 'An accepted contact request is required to connect.';
      end if;
    elsif new.status <> 'withdrawn'
       or old.status not in ('submitted', 'viewed', 'shortlisted', 'awaiting_response') then
      raise exception 'Applicants may only withdraw an application before connection.';
    end if;
  else
    select j.poster_id
      into v_poster_id
      from public.jobs j
     where j.id = old.job_id;

    if auth.uid() <> v_poster_id then
      raise exception 'Only the applicant or job poster may update this application.';
    end if;

    if new.status not in ('viewed', 'shortlisted', 'awaiting_response', 'declined')
       or old.status not in ('submitted', 'viewed', 'shortlisted', 'awaiting_response') then
      raise exception 'That application status change is not allowed.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

commit;
