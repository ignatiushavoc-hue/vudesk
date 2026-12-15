-- Make report ownership validation explicit and prevent client-supplied evidence fields.
begin;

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
  v_message_body text;
  v_conversation_id uuid;
begin
  if auth.uid() is null or new.reporter_id is distinct from auth.uid() then
    raise exception 'You can only submit a report from your own account.';
  end if;

  -- Evidence is always captured from the database, never trusted from the client.
  new.target_message_body := null;
  new.target_conversation_id := null;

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

  if exists (
    select 1 from public.reports r
     where r.reporter_id = auth.uid()
       and r.target_type = new.target_type
       and r.target_id = new.target_id
       and r.created_at > now() - interval '24 hours'
  ) then
    raise exception 'You have already reported this recently.';
  end if;

  if new.target_type = 'job' then
    select j.poster_id into v_target_user_id
      from public.jobs j
     where j.id = new.target_id and j.status <> 'draft';
    v_target_exists := found;

  elsif new.target_type in ('profile', 'user') then
    select p.id into v_target_user_id
      from public.profiles p
     where p.id = new.target_id and p.account_deleted_at is null;
    v_target_exists := found;

  elsif new.target_type = 'application' then
    select a.applicant_id into v_target_user_id
      from public.job_applications a
     where a.id = new.target_id;
    v_target_exists := found;

  elsif new.target_type = 'message' then
    select m.sender_id, m.body, m.conversation_id
      into v_target_user_id, v_message_body, v_conversation_id
      from public.conversation_messages m
      join public.conversations c on c.id = m.conversation_id
     where m.id = new.target_id
       and (c.participant_one = auth.uid() or c.participant_two = auth.uid());
    v_target_exists := found;

    if v_target_exists then
      new.target_message_body := v_message_body;
      new.target_conversation_id := v_conversation_id;
    end if;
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

comment on function public.prepare_vudesk_report() is
  'Validates authenticated report ownership, throttles duplicate submissions, and snapshots message evidence from the database rather than client input.';

commit;
