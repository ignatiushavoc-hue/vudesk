-- Stop notifying applicants when a poster merely opens their application.
-- Keep notifications for meaningful status changes and new applications.
begin;

create or replace function public.notify_job_application_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_poster_id uuid;
  v_job_title text;
  v_applicant_name text;
  v_type text;
  v_title text;
  v_body text;
begin
  select j.poster_id, j.title
    into v_poster_id, v_job_title
    from public.jobs j
   where j.id = new.job_id;

  if tg_op = 'INSERT' then
    select coalesce(nullif(btrim(p.display_name), ''), 'A user')
      into v_applicant_name
      from public.profiles p
     where p.id = new.applicant_id;

    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        v_poster_id,
        new.applicant_id,
        'new_application',
        'New application received',
        coalesce(v_applicant_name, 'A user') || ' applied for ' || v_job_title || '.',
        jsonb_build_object('application_id', new.id, 'job_id', new.job_id)
      );
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'shortlisted' then
    v_type := 'application_shortlisted';
    v_title := 'You were shortlisted';
    v_body := 'Your application for ' || v_job_title || ' was shortlisted.';
  elsif new.status = 'awaiting_response' then
    v_type := 'application_awaiting_response';
    v_title := 'The poster wants to continue';
    v_body := 'The poster moved your application for ' || v_job_title || ' to awaiting response.';
  elsif new.status = 'declined' then
    v_type := 'application_declined';
    v_title := 'Application declined';
    v_body := 'Your application for ' || v_job_title || ' was declined.';
  else
    -- Opening an application or unrelated status changes are not applicant alerts.
    return new;
  end if;

  insert into public.notifications
    (recipient_id, actor_id, notification_type, title, body, data)
  values
    (
      new.applicant_id,
      v_poster_id,
      v_type,
      v_title,
      v_body,
      jsonb_build_object('application_id', new.id, 'job_id', new.job_id)
    );

  return new;
end;
$function$;

delete from public.notifications
 where notification_type = 'application_viewed';

commit;
