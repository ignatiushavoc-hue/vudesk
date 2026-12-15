-- Extend reports to cover message and account reports submitted from the inbox.
-- Message reports are limited to conversations the reporter participates in.

begin;

alter table public.reports
  drop constraint if exists reports_target_type_check;

alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('job', 'profile', 'application', 'message', 'user'));

create or replace function public.prepare_vudesk_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_target_user_id uuid;
  v_target_exists boolean := false;
  v_recent_count integer;
begin
  if auth.uid() is null or new.reporter_id <> auth.uid() then
    raise exception 'You can only submit a report from your own account.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(auth.uid()::text, 17)
  );

  select count(*)::integer
    into v_recent_count
    from public.reports r
   where r.reporter_id = auth.uid()
     and r.created_at > now() - interval '24 hours';

  if v_recent_count >= 5 then
    raise exception 'Report limit reached. Try again later.';
  end if;

  if new.target_type = 'job' then
    select j.poster_id
      into v_target_user_id
      from public.jobs j
     where j.id = new.target_id
       and j.status <> 'draft';
    v_target_exists := found;
  elsif new.target_type = 'profile' then
    select p.id
      into v_target_user_id
      from public.profiles p
     where p.id = new.target_id;
    v_target_exists := found;
  elsif new.target_type = 'application' then
    select a.applicant_id
      into v_target_user_id
      from public.job_applications a
     where a.id = new.target_id;
    v_target_exists := found;
  elsif new.target_type = 'message' then
    select m.sender_id
      into v_target_user_id
      from public.conversation_messages m
      join public.conversations c on c.id = m.conversation_id
     where m.id = new.target_id
       and (c.participant_one = auth.uid() or c.participant_two = auth.uid());
    v_target_exists := found;
  elsif new.target_type = 'user' then
    select u.id
      into v_target_user_id
      from auth.users u
     where u.id = new.target_id;
    v_target_exists := found;
  end if;

  if not v_target_exists then
    raise exception 'The item you are trying to report could not be found or you do not have access to it.';
  end if;

  if v_target_user_id = auth.uid() then
    raise exception 'You cannot report your own content.';
  end if;

  new.target_user_id := v_target_user_id;
  new.status := 'pending';
  new.moderator_notes := null;
  new.resolved_at := null;
  new.created_at := now();
  new.updated_at := now();

  return new;
end;
$function$;

comment on constraint reports_target_type_check on public.reports is
  'Supported report targets: jobs, profiles, applications, messages in the reporter’s conversations, and user accounts.';

commit;
