-- Retire mutual contact sharing. Users arrange external contact details voluntarily
-- through their existing VUDesk conversations; applications remain independent.
begin;

-- Keep account deletion cleanup, but remove its dependency on contact requests.
create or replace function public.disconnect_contacts_for_deleted_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.account_deleted_at is null and new.account_deleted_at is not null then
    delete from public.portfolio_items
     where user_id = new.id;

    delete from public.job_application_media
     where applicant_id = new.id;

    update public.commission_requests
       set status = case when client_id = new.id then 'withdrawn' else 'declined' end
     where status = 'submitted'
       and (client_id = new.id or creator_id = new.id);

    update public.commissions
       set status = 'cancelled'
     where status not in ('completed', 'declined', 'cancelled', 'expired')
       and (creator_id = new.id or client_profile_id = new.id);

    update public.job_applications a
       set status = case when a.applicant_id = new.id then 'withdrawn' else 'declined' end
     where a.status in ('submitted', 'viewed', 'shortlisted', 'awaiting_response')
       and (
         a.applicant_id = new.id
         or exists (
           select 1 from public.jobs j
            where j.id = a.job_id and j.poster_id = new.id
         )
       );
  end if;

  return new;
end;
$function$;

drop trigger if exists contact_requests_notify on public.contact_requests;
drop trigger if exists contact_requests_guard_moderated_application on public.contact_requests;
drop trigger if exists job_applications_cancel_pending_contact on public.job_applications;

drop table if exists public.contact_requests cascade;
drop table if exists public.user_contact_methods cascade;

drop function if exists public.notify_contact_request_event();
drop function if exists public.guard_moderated_contact_request();
drop function if exists public.cancel_pending_contact_for_closed_application();
drop function if exists public.request_application_contact(uuid);
drop function if exists public.respond_to_contact_request(uuid, boolean);
drop function if exists public.disconnect_contact_request(uuid);
drop function if exists public.vudesk_contact_accounts_visible(uuid, uuid);

-- "Connected" previously meant that a contact-sharing request was accepted.
-- Reclassify those applications as awaiting discussion, without sending a new
-- notification to users during this schema migration.
alter table public.job_applications disable trigger job_applications_notify;
select pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);

update public.job_applications
   set status = 'awaiting_response'
 where status = 'connected';

alter table public.job_applications enable trigger job_applications_notify;

update public.job_application_status_events
   set to_status = 'awaiting_response'
 where to_status = 'connected';

update public.job_application_status_events
   set from_status = 'awaiting_response'
 where from_status = 'connected';

alter table public.job_applications
  drop constraint if exists job_applications_status_check;

alter table public.job_applications
  add constraint job_applications_status_check
  check (status in (
    'submitted',
    'viewed',
    'shortlisted',
    'awaiting_response',
    'declined',
    'withdrawn'
  ));

alter table public.job_application_status_events
  drop constraint if exists job_application_status_events_to_status_check;

alter table public.job_application_status_events
  add constraint job_application_status_events_to_status_check
  check (to_status in (
    'submitted',
    'viewed',
    'shortlisted',
    'awaiting_response',
    'declined',
    'withdrawn'
  ));

-- Rebuild the application guard without any contact-sharing prerequisite.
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
       and j.expires_at > now();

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

    if new.status not in ('viewed', 'shortlisted', 'awaiting_response', 'declined')
       or old.status not in ('submitted', 'viewed', 'shortlisted', 'awaiting_response') then
      raise exception 'That application status change is not allowed.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

-- Remove obsolete contact-request notification types and history.
delete from public.notifications
 where notification_type in (
   'contact_request_received',
   'contact_request_accepted',
   'contact_request_declined',
   'contact_request_expired',
   'contact_request_expiring_soon'
 );

alter table public.notifications
  drop constraint if exists notifications_notification_type_check;

alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type in (
    'new_application',
    'application_viewed',
    'application_shortlisted',
    'application_awaiting_response',
    'application_declined',
    'job_expiring_soon',
    'job_expired',
    'job_reopened'
  ));

-- Keep the existing scheduled worker and job-expiry behavior, but remove all
-- contact-request reminders and expiry processing from it.
create or replace function public.process_vudesk_expirations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_contact_reminders integer := 0;
  v_job_reminders integer := 0;
  v_contacts_expired integer := 0;
  v_jobs_expired integer := 0;
begin
  with due as (
    select j.id, j.poster_id, j.title
      from public.jobs j
     where j.status = 'open'
       and j.expires_at > now()
       and j.expires_at <= now() + interval '24 hours'
  ),
  inserted as (
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data, dedupe_key)
    select
      d.poster_id,
      null,
      'job_expiring_soon',
      'Your job listing expires soon',
      'Your listing "' || d.title || '" expires within 24 hours.',
      jsonb_build_object('job_id', d.id),
      'job-expiring:' || d.id::text || ':' || d.poster_id::text || ':' ||
        (select coalesce(j.published_at::text, j.created_at::text)
           from public.jobs j where j.id = d.id)
    from due d
    on conflict (dedupe_key) where dedupe_key is not null do nothing
    returning id
  )
  select count(*)::integer into v_job_reminders from inserted;

  with expired as (
    update public.jobs j
       set status = 'expired'
     where j.status in ('open', 'paused')
       and j.expires_at is not null
       and j.expires_at <= now()
    returning j.id
  )
  select count(*)::integer into v_jobs_expired from expired;

  return jsonb_build_object(
    'contact_request_reminders_created', v_contact_reminders,
    'job_expiry_reminders_created', v_job_reminders,
    'contact_requests_expired', v_contacts_expired,
    'jobs_expired', v_jobs_expired
  );
end;
$function$;

revoke all on function public.process_vudesk_expirations()
  from public, anon, authenticated;
grant execute on function public.process_vudesk_expirations()
  to service_role;

comment on function public.process_vudesk_expirations() is
  'Processes job-listing reminders and expiry. Run from the trusted scheduled task; safe to run repeatedly.';

comment on function public.disconnect_contacts_for_deleted_profile() is
  'Removes personal portfolio and application-media metadata, closes active applications and commissions when a profile is tombstoned by account deletion.';

commit;
