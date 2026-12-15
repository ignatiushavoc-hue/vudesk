-- Prevent new mutual-contact requests involving hidden or deleted accounts.
-- Private profile visibility remains unaffected.

begin;

create or replace function public.request_application_contact(p_application_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_poster_id uuid;
  v_applicant_id uuid;
  v_status text;
  v_request_id uuid;
  v_recent_user_requests integer;
  v_recent_application_requests integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to request contact.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(auth.uid()::text, 0)
  );

  select j.poster_id, a.applicant_id, a.status
    into v_poster_id, v_applicant_id, v_status
    from public.job_applications a
    join public.jobs j on j.id = a.job_id
   where a.id = p_application_id
   for update of a;

  if not found then
    raise exception 'Application not found.';
  end if;

  if auth.uid() <> v_poster_id then
    raise exception 'Only the job poster can request contact.';
  end if;

  if v_status not in ('submitted', 'viewed', 'shortlisted', 'awaiting_response') then
    raise exception 'This application is not eligible for a contact request.';
  end if;

  if not exists (
    select 1
      from public.profiles poster
      join public.profiles applicant on applicant.id = v_applicant_id
     where poster.id = v_poster_id
       and poster.moderation_hidden = false
       and poster.account_deleted_at is null
       and applicant.moderation_hidden = false
       and applicant.account_deleted_at is null
  ) then
    raise exception 'Contact requests are unavailable for this account.';
  end if;

  update public.contact_requests
     set status = 'expired',
         responded_at = now()
   where application_id = p_application_id
     and status = 'pending'
     and expires_at <= now();

  if exists (
    select 1
      from public.contact_requests cr
     where cr.application_id = p_application_id
       and cr.status = 'pending'
       and cr.expires_at > now()
  ) then
    raise exception 'A contact request is already awaiting a response.';
  end if;

  if exists (
    select 1
      from public.contact_requests cr
     where cr.application_id = p_application_id
       and cr.status = 'accepted'
       and cr.disconnected_at is null
  ) then
    raise exception 'You are already connected through this application.';
  end if;

  select count(*)::integer
    into v_recent_user_requests
    from public.contact_requests cr
   where cr.requester_id = auth.uid()
     and cr.created_at > now() - interval '24 hours';

  if v_recent_user_requests >= 5 then
    raise exception 'Contact request limit reached. Try again later.';
  end if;

  select count(*)::integer
    into v_recent_application_requests
    from public.contact_requests cr
   where cr.application_id = p_application_id
     and cr.created_at > now() - interval '7 days';

  if v_recent_application_requests >= 3 then
    raise exception 'Too many contact requests have been sent for this application.';
  end if;

  insert into public.contact_requests
    (application_id, requester_id, recipient_id, status, expires_at)
  values
    (p_application_id, v_poster_id, v_applicant_id, 'pending', now() + interval '7 days')
  returning id into v_request_id;

  return v_request_id;
end;
$function$;

revoke all on function public.request_application_contact(uuid) from public, anon;
grant execute on function public.request_application_contact(uuid) to authenticated;

commit;
