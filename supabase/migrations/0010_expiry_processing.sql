-- VUDesk expiry processing.
-- Adds idempotent reminders and a privileged function for scheduled processing.
-- A Supabase Cron schedule or external scheduler must invoke the function.
-- Requires migrations 0001-0009.

begin;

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
    'contact_request_received',
    'contact_request_accepted',
    'contact_request_declined',
    'contact_request_expired',
    'contact_request_expiring_soon',
    'job_expiring_soon',
    'job_expired',
    'job_reopened'
  ));

alter table public.notifications
  add column if not exists dedupe_key text;

create unique index if not exists notifications_dedupe_key_unique
  on public.notifications (dedupe_key)
  where dedupe_key is not null;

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
  -- Send a single reminder during the final 24 hours of a pending request.
  with due as (
    select cr.id, cr.requester_id, cr.recipient_id, cr.application_id
      from public.contact_requests cr
     where cr.status = 'pending'
       and cr.expires_at > now()
       and cr.expires_at <= now() + interval '24 hours'
  ),
  inserted as (
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data, dedupe_key)
    select
      d.recipient_id,
      d.requester_id,
      'contact_request_expiring_soon',
      'Contact request expires soon',
      'A contact request is due to expire within 24 hours.',
      jsonb_build_object('contact_request_id', d.id, 'application_id', d.application_id),
      'contact-request-expiring:' || d.id::text || ':' || d.recipient_id::text
    from due d
    on conflict (dedupe_key) where dedupe_key is not null do nothing
    returning id
  )
  select count(*)::integer into v_contact_reminders from inserted;

  -- Remind posters once during the final 24 hours of a live listing.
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

  -- Expire unanswered contact requests. Migration 0009's trigger notifies posters.
  with expired as (
    update public.contact_requests cr
       set status = 'expired',
           responded_at = now()
     where cr.status = 'pending'
       and cr.expires_at <= now()
    returning cr.id
  )
  select count(*)::integer into v_contacts_expired from expired;

  -- Expire open and paused listings whose 30-day period has elapsed.
  -- Migration 0009's trigger creates the poster notification.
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

revoke all on function public.process_vudesk_expirations() from public, anon, authenticated;
grant execute on function public.process_vudesk_expirations() to service_role;

comment on function public.process_vudesk_expirations() is
  'Run from a trusted scheduled task (for example Supabase Cron). Requires service_role. Safe to run repeatedly.';

commit;
