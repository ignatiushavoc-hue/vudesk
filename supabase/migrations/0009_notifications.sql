-- VUDesk in-app notifications.
-- Notifications contain identifiers and event summaries only; never contact details.
-- Email delivery and scheduled expiry reminders are separate integrations.
-- Requires migrations 0001-0008.

begin;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  notification_type text not null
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
      'job_expired',
      'job_reopened'
    )),
  title text not null
    check (char_length(btrim(title)) between 1 and 120),
  body text not null
    check (char_length(btrim(body)) between 1 and 500),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
grant select, update (read_at) on public.notifications to authenticated;

drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications"
  on public.notifications
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "Users can mark their own notifications read" on public.notifications;
create policy "Users can mark their own notifications read"
  on public.notifications
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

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

  select coalesce(nullif(btrim(p.display_name), ''), 'A user')
    into v_applicant_name
    from public.profiles p
   where p.id = new.applicant_id;

  if tg_op = 'INSERT' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        v_poster_id,
        new.applicant_id,
        'new_application',
        'New application received',
        v_applicant_name || ' applied for ' || v_job_title || '.',
        jsonb_build_object('application_id', new.id, 'job_id', new.job_id)
      );
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'viewed' then
    v_type := 'application_viewed';
    v_title := 'Application viewed';
    v_body := 'Your application for ' || v_job_title || ' was viewed.';
  elsif new.status = 'shortlisted' then
    v_type := 'application_shortlisted';
    v_title := 'You were shortlisted';
    v_body := 'Your application for ' || v_job_title || ' was shortlisted.';
  elsif new.status = 'awaiting_response' then
    v_type := 'application_awaiting_response';
    v_title := 'Application update';
    v_body := 'The poster updated your application for ' || v_job_title || '.';
  elsif new.status = 'declined' then
    v_type := 'application_declined';
    v_title := 'Application update';
    v_body := 'Your application for ' || v_job_title || ' was declined.';
  else
    -- Contact acceptance has its own notification event.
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

drop trigger if exists job_applications_notify on public.job_applications;
create trigger job_applications_notify
  after insert or update of status on public.job_applications
  for each row
  execute function public.notify_job_application_event();

create or replace function public.notify_contact_request_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_job_title text;
  v_type text;
  v_title text;
  v_body text;
begin
  select j.title
    into v_job_title
    from public.job_applications a
    join public.jobs j on j.id = a.job_id
   where a.id = new.application_id;

  if tg_op = 'INSERT' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.recipient_id,
        new.requester_id,
        'contact_request_received',
        'Contact request received',
        'The poster wants to connect about ' || coalesce(v_job_title, 'a job') || '.',
        jsonb_build_object('contact_request_id', new.id, 'application_id', new.application_id)
      );
    return new;
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'accepted' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.requester_id,
        new.recipient_id,
        'contact_request_accepted',
        'Contact request accepted',
        'Your contact request for ' || coalesce(v_job_title, 'the job') || ' was accepted.',
        jsonb_build_object('contact_request_id', new.id, 'application_id', new.application_id)
      ),
      (
        new.recipient_id,
        new.requester_id,
        'contact_request_accepted',
        'You are now connected',
        'You accepted a contact request for ' || coalesce(v_job_title, 'the job') || '.',
        jsonb_build_object('contact_request_id', new.id, 'application_id', new.application_id)
      );
  elsif new.status = 'declined' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.requester_id,
        new.recipient_id,
        'contact_request_declined',
        'Contact request declined',
        'Your contact request for ' || coalesce(v_job_title, 'the job') || ' was declined.',
        jsonb_build_object('contact_request_id', new.id, 'application_id', new.application_id)
      );
  elsif new.status = 'expired' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.requester_id,
        new.recipient_id,
        'contact_request_expired',
        'Contact request expired',
        'The contact request for ' || coalesce(v_job_title, 'the job') || ' expired without a response.',
        jsonb_build_object('contact_request_id', new.id, 'application_id', new.application_id)
      );
  end if;

  return new;
end;
$function$;

drop trigger if exists contact_requests_notify on public.contact_requests;
create trigger contact_requests_notify
  after insert or update of status on public.contact_requests
  for each row
  execute function public.notify_contact_request_event();

create or replace function public.notify_job_lifecycle_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'expired' and old.status is distinct from 'expired' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.poster_id,
        null,
        'job_expired',
        'Your job listing expired',
        'Your listing "' || new.title || '" has expired. You can reopen it if the opportunity is still available.',
        jsonb_build_object('job_id', new.id)
      );
  elsif new.status = 'open' and old.status = 'expired' then
    insert into public.notifications
      (recipient_id, actor_id, notification_type, title, body, data)
    values
      (
        new.poster_id,
        null,
        'job_reopened',
        'Your job listing was reopened',
        'Your listing "' || new.title || '" is open for another 30 days.',
        jsonb_build_object('job_id', new.id)
      );
  end if;

  return new;
end;
$function$;

drop trigger if exists jobs_notify_lifecycle on public.jobs;
create trigger jobs_notify_lifecycle
  after update of status on public.jobs
  for each row
  execute function public.notify_job_lifecycle_event();

comment on table public.notifications is
  'Private in-app event notifications. Payloads contain resource IDs only, never private contact details.';

commit;
