-- VUDesk workflow hardening.
-- Restricts job lifecycle changes, freezes application links after review begins,
-- and limits repeated contact requests.
-- Requires migrations 0001-0010.

begin;

-- Job status is a controlled lifecycle, not a freely editable field.
create or replace function public.guard_job_listing_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text := auth.role();
  v_uid uuid := auth.uid();
begin
  if v_role = 'service_role' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if v_uid is null or new.poster_id <> v_uid then
      raise exception 'You can only create a job for your own account.';
    end if;

    if new.status not in ('draft', 'open') then
      raise exception 'A new job must start as a draft or be published as open.';
    end if;

    return new;
  end if;

  if v_uid is null or old.poster_id <> v_uid then
    raise exception 'Only the job poster can change this listing.';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status = 'draft' and new.status = 'open' then
    return new;
  elsif old.status = 'open' and new.status in ('paused', 'filled', 'closed') then
    return new;
  elsif old.status = 'paused' and new.status in ('open', 'filled', 'closed') then
    return new;
  elsif old.status = 'expired' and new.status in ('open', 'closed') then
    return new;
  end if;

  raise exception 'That job status change is not allowed.';
end;
$function$;

drop trigger if exists jobs_guard_status on public.jobs;
create trigger jobs_guard_status
  before insert or update of status on public.jobs
  for each row
  execute function public.guard_job_listing_status();

-- Application links can be edited only while the application is still submitted.
-- This gives applicants a short setup window immediately after submitting,
-- but freezes the submitted portfolio references once the poster reviews it.
drop policy if exists "Applicants can add links to their applications" on public.job_application_links;
create policy "Applicants can add links to their applications"
  on public.job_application_links
  for insert
  to authenticated
  with check (
    exists (
      select 1
        from public.job_applications a
       where a.id = job_application_links.application_id
         and a.applicant_id = (select auth.uid())
         and a.status = 'submitted'
    )
  );

drop policy if exists "Applicants can update their application links" on public.job_application_links;
create policy "Applicants can update their application links"
  on public.job_application_links
  for update
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
       where a.id = job_application_links.application_id
         and a.applicant_id = (select auth.uid())
         and a.status = 'submitted'
    )
  )
  with check (
    exists (
      select 1
        from public.job_applications a
       where a.id = job_application_links.application_id
         and a.applicant_id = (select auth.uid())
         and a.status = 'submitted'
    )
  );

drop policy if exists "Applicants can delete their application links" on public.job_application_links;
create policy "Applicants can delete their application links"
  on public.job_application_links
  for delete
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
       where a.id = job_application_links.application_id
         and a.applicant_id = (select auth.uid())
         and a.status = 'submitted'
    )
  );

-- Database-side limits apply even if the client is modified or bypassed.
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

  -- Serialize this user's requests so concurrent calls cannot bypass the limits.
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
