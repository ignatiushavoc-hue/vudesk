-- VUDesk mutual contact requests.
-- Contact details remain private until the applicant accepts the poster's request.
-- VUDesk does not provide messaging, negotiation, payments or transaction guarantees.
-- Requires migrations 0001-0007.

begin;

create table if not exists public.user_contact_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  method_type text not null
    check (method_type in ('discord', 'instagram', 'email', 'other')),
  label text
    check (label is null or char_length(btrim(label)) between 1 and 60),
  value text not null
    check (char_length(btrim(value)) between 1 and 300),
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_contact_methods_user_type_value_unique
    unique (user_id, method_type, value)
);

create index if not exists user_contact_methods_user_idx
  on public.user_contact_methods (user_id, is_enabled);

alter table public.user_contact_methods enable row level security;
revoke all on table public.user_contact_methods from anon, authenticated;
grant select, insert, update, delete on public.user_contact_methods to authenticated;

drop policy if exists "Users can manage their own contact methods" on public.user_contact_methods;
create policy "Users can manage their own contact methods"
  on public.user_contact_methods
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Connected users can view enabled contact methods" on public.user_contact_methods;
create policy "Connected users can view enabled contact methods"
  on public.user_contact_methods
  for select
  to authenticated
  using (
    is_enabled
    and exists (
      select 1
        from public.contact_requests cr
       where cr.status = 'accepted'
         and cr.disconnected_at is null
         and (
           (cr.requester_id = (select auth.uid()) and cr.recipient_id = user_contact_methods.user_id)
           or
           (cr.recipient_id = (select auth.uid()) and cr.requester_id = user_contact_methods.user_id)
         )
    )
  );

create table if not exists public.contact_requests (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  responded_at timestamptz,
  disconnected_at timestamptz,
  constraint contact_requests_distinct_users check (requester_id <> recipient_id),
  constraint contact_requests_expiry_after_creation check (expires_at > created_at)
);

create unique index if not exists contact_requests_one_pending_per_application
  on public.contact_requests (application_id)
  where status = 'pending';

create index if not exists contact_requests_recipient_pending_idx
  on public.contact_requests (recipient_id, expires_at)
  where status = 'pending';

create index if not exists contact_requests_participants_idx
  on public.contact_requests (requester_id, recipient_id, created_at desc);

alter table public.contact_requests enable row level security;
revoke all on table public.contact_requests from anon, authenticated;
grant select on public.contact_requests to authenticated;

drop policy if exists "Participants can view their contact requests" on public.contact_requests;
create policy "Participants can view their contact requests"
  on public.contact_requests
  for select
  to authenticated
  using (
    requester_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );

-- Replace the application guard so only an accepted mutual contact request
-- can move an application into the connected state.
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
begin
  if auth.uid() is null then
    raise exception 'Sign in to request contact.';
  end if;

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

  insert into public.contact_requests
    (application_id, requester_id, recipient_id, status, expires_at)
  values
    (p_application_id, v_poster_id, v_applicant_id, 'pending', now() + interval '7 days')
  returning id into v_request_id;

  return v_request_id;
end;
$function$;

create or replace function public.respond_to_contact_request(
  p_request_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_application_id uuid;
  v_recipient_id uuid;
  v_status text;
  v_expires_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Sign in to respond to a contact request.';
  end if;

  select cr.application_id, cr.recipient_id, cr.status, cr.expires_at
    into v_application_id, v_recipient_id, v_status, v_expires_at
    from public.contact_requests cr
   where cr.id = p_request_id
   for update;

  if not found then
    raise exception 'Contact request not found.';
  end if;

  if auth.uid() <> v_recipient_id then
    raise exception 'Only the recipient can respond to this request.';
  end if;

  if v_status <> 'pending' then
    raise exception 'This contact request is no longer pending.';
  end if;

  if v_expires_at <= now() then
    update public.contact_requests
       set status = 'expired',
           responded_at = now()
     where id = p_request_id;
    raise exception 'This contact request has expired.';
  end if;

  update public.contact_requests
     set status = case when p_accept then 'accepted' else 'declined' end,
         responded_at = now()
   where id = p_request_id;

  if p_accept then
    update public.job_applications
       set status = 'connected'
     where id = v_application_id;
  end if;
end;
$function$;

create or replace function public.disconnect_contact_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Sign in to disconnect.';
  end if;

  update public.contact_requests
     set disconnected_at = now()
   where id = p_request_id
     and status = 'accepted'
     and disconnected_at is null
     and (requester_id = auth.uid() or recipient_id = auth.uid());

  if not found then
    raise exception 'Active connection not found.';
  end if;
end;
$function$;

revoke all on function public.request_application_contact(uuid) from public, anon;
revoke all on function public.respond_to_contact_request(uuid, boolean) from public, anon;
revoke all on function public.disconnect_contact_request(uuid) from public, anon;
grant execute on function public.request_application_contact(uuid) to authenticated;
grant execute on function public.respond_to_contact_request(uuid, boolean) to authenticated;
grant execute on function public.disconnect_contact_request(uuid) to authenticated;

commit;
