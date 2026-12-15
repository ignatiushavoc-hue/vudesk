-- VUDesk job applications foundation.
-- Applicants and job posters can review applications; VUDesk does not manage
-- negotiations, payments, delivery or transaction disputes.
-- Requires migrations 0001-0006.

begin;

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  introduction text not null
    check (char_length(btrim(introduction)) between 50 and 1000),
  availability_date date,
  status text not null default 'submitted'
    check (status in (
      'submitted',
      'viewed',
      'shortlisted',
      'awaiting_response',
      'connected',
      'declined',
      'withdrawn'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.job_applications is
  'Private applications visible only to the applicant and the poster of the related job.';

-- Withdrawn applications remain as history and do not block a fresh application.
-- Every other status, including declined, prevents reapplication to that job.
create unique index if not exists job_applications_one_nonwithdrawn_per_applicant
  on public.job_applications (job_id, applicant_id)
  where status <> 'withdrawn';

create index if not exists job_applications_job_created_idx
  on public.job_applications (job_id, created_at desc);
create index if not exists job_applications_applicant_created_idx
  on public.job_applications (applicant_id, created_at desc);
create index if not exists job_applications_status_idx
  on public.job_applications (status, updated_at desc);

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

  -- Application identity and content cannot be rewritten after submission.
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

drop trigger if exists job_applications_guard on public.job_applications;
create trigger job_applications_guard
  before insert or update on public.job_applications
  for each row
  execute function public.guard_job_application();

drop trigger if exists job_applications_set_updated_at on public.job_applications;
create trigger job_applications_set_updated_at
  before update on public.job_applications
  for each row
  execute function public.set_updated_at();

alter table public.job_applications enable row level security;

revoke all on table public.job_applications from anon, authenticated;
grant select on public.job_applications to authenticated;
grant insert on public.job_applications to authenticated;
grant update (status) on public.job_applications to authenticated;

drop policy if exists "Applicants and job posters can view applications" on public.job_applications;
create policy "Applicants and job posters can view applications"
  on public.job_applications
  for select
  to authenticated
  using (
    applicant_id = (select auth.uid())
    or exists (
      select 1
        from public.jobs j
       where j.id = job_applications.job_id
         and j.poster_id = (select auth.uid())
    )
  );

drop policy if exists "Users can submit applications for themselves" on public.job_applications;
create policy "Users can submit applications for themselves"
  on public.job_applications
  for insert
  to authenticated
  with check (applicant_id = (select auth.uid()));

drop policy if exists "Applicants and posters can update application status" on public.job_applications;
create policy "Applicants and posters can update application status"
  on public.job_applications
  for update
  to authenticated
  using (
    applicant_id = (select auth.uid())
    or exists (
      select 1
        from public.jobs j
       where j.id = job_applications.job_id
         and j.poster_id = (select auth.uid())
    )
  )
  with check (
    applicant_id = (select auth.uid())
    or exists (
      select 1
        from public.jobs j
       where j.id = job_applications.job_id
         and j.poster_id = (select auth.uid())
    )
  );

-- Applicants may attach a small set of portfolio or external links to an application.
create table if not exists public.job_application_links (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  link_type text not null
    check (link_type in ('portfolio', 'external')),
  url text not null
    check (char_length(url) <= 2048 and url ~* '^https?://'),
  label text
    check (label is null or char_length(label) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists job_application_links_application_idx
  on public.job_application_links (application_id, created_at);

alter table public.job_application_links enable row level security;
revoke all on table public.job_application_links from anon, authenticated;
grant select, insert, update, delete on public.job_application_links to authenticated;

drop policy if exists "Applicants and posters can view application links" on public.job_application_links;
create policy "Applicants and posters can view application links"
  on public.job_application_links
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
        left join public.jobs j on j.id = a.job_id
       where a.id = job_application_links.application_id
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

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
    )
  )
  with check (
    exists (
      select 1
        from public.job_applications a
       where a.id = job_application_links.application_id
         and a.applicant_id = (select auth.uid())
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
    )
  );

-- Immutable status history for the applicant and the job poster.
create table if not exists public.job_application_status_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status text,
  to_status text not null
    check (to_status in (
      'submitted',
      'viewed',
      'shortlisted',
      'awaiting_response',
      'connected',
      'declined',
      'withdrawn'
    )),
  created_at timestamptz not null default now()
);

create index if not exists job_application_events_application_idx
  on public.job_application_status_events (application_id, created_at);

create or replace function public.record_job_application_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    insert into public.job_application_status_events
      (application_id, actor_id, from_status, to_status)
    values
      (new.id, auth.uid(), null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.job_application_status_events
      (application_id, actor_id, from_status, to_status)
    values
      (new.id, auth.uid(), old.status, new.status);
  end if;

  return new;
end;
$function$;

drop trigger if exists job_applications_record_status_event on public.job_applications;
create trigger job_applications_record_status_event
  after insert or update of status on public.job_applications
  for each row
  execute function public.record_job_application_status_event();

alter table public.job_application_status_events enable row level security;
revoke all on table public.job_application_status_events from anon, authenticated;
grant select on public.job_application_status_events to authenticated;

drop policy if exists "Applicants and posters can view application status history" on public.job_application_status_events;
create policy "Applicants and posters can view application status history"
  on public.job_application_status_events
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
        left join public.jobs j on j.id = a.job_id
       where a.id = job_application_status_events.application_id
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

commit;
