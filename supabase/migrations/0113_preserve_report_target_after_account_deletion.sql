-- Keep moderation evidence reportable when the reported account has been
-- deleted. target_user_id is Auth-linked and therefore becomes null after
-- deletion; target_profile_id preserves the durable profile tombstone for
-- moderator context without implying that the account can still be suspended.

begin;

alter table public.reports
  add column if not exists target_profile_id uuid
    references public.profiles(id) on delete set null;

update public.reports r
   set target_profile_id = p.id
  from public.profiles p
 where r.target_profile_id is null
   and p.id = case
     when r.target_type in ('profile', 'user') then r.target_id
     when r.target_type = 'job' then (
       select j.poster_id from public.jobs j where j.id = r.target_id
     )
     when r.target_type = 'application' then (
       select a.applicant_id from public.job_applications a where a.id = r.target_id
     )
     when r.target_type = 'message' then coalesce(
       (select m.sender_id from public.conversation_messages m where m.id = r.target_id),
       r.target_user_id
     )
     else null
   end;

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

  -- Evidence and target identity are always captured by the database.
  new.target_message_body := null;
  new.target_conversation_id := null;
  new.target_profile_id := null;
  new.target_user_id := null;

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

  new.target_profile_id := v_target_user_id;
  if v_target_user_id is not null and exists (
    select 1 from auth.users u where u.id = v_target_user_id
  ) then
    new.target_user_id := v_target_user_id;
  end if;

  new.status := 'pending';
  new.moderator_notes := null;
  new.resolved_at := null;
  new.created_at := now();
  new.updated_at := now();

  return new;
end;
$function$;

create or replace function public.get_vudesk_report_context(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_report public.reports%rowtype;
  v_context jsonb;
begin
  if auth.uid() is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  select * into v_report
    from public.reports
   where id = p_report_id;

  if not found then
    raise exception 'Report not found.';
  end if;

  if v_report.target_type = 'job' then
    select jsonb_build_object(
      'title', j.title,
      'description', j.description,
      'requirements', j.requirements,
      'category', j.category,
      'status', j.status,
      'moderation_hidden', j.moderation_hidden,
      'created_at', j.created_at,
      'poster_id', j.poster_id
    ) into v_context
      from public.jobs j where j.id = v_report.target_id;

  elsif v_report.target_type = 'profile' then
    select jsonb_build_object(
      'display_name', p.display_name,
      'imvu_username', p.imvu_username,
      'bio', p.bio,
      'specialties', p.specialties,
      'services', p.services,
      'profile_visibility', p.profile_visibility,
      'moderation_hidden', p.moderation_hidden,
      'account_deleted', p.account_deleted_at is not null,
      'created_at', p.created_at
    ) into v_context
      from public.profiles p where p.id = v_report.target_id;

  elsif v_report.target_type = 'application' then
    select jsonb_build_object(
      'introduction', a.introduction,
      'status', a.status,
      'moderation_hidden', a.moderation_hidden,
      'created_at', a.created_at,
      'job_title', j.title,
      'job_id', j.id,
      'applicant_id', a.applicant_id,
      'applicant_name', p.display_name,
      'applicant_imvu_username', p.imvu_username
    ) into v_context
      from public.job_applications a
      join public.jobs j on j.id = a.job_id
      left join public.profiles p on p.id = a.applicant_id
     where a.id = v_report.target_id;

  elsif v_report.target_type = 'message' then
    select jsonb_build_object(
      'body', v_report.target_message_body,
      'created_at', v_report.created_at,
      'sender_id', v_report.target_profile_id,
      'sender_name', p.display_name,
      'conversation_id', v_report.target_conversation_id
    ) into v_context
      from (select v_report.target_profile_id as sender_id) s
      left join public.profiles p on p.id = s.sender_id;

  elsif v_report.target_type = 'user' then
    select jsonb_build_object(
      'display_name', p.display_name,
      'imvu_username', p.imvu_username,
      'bio', p.bio,
      'profile_visibility', p.profile_visibility,
      'created_at', p.created_at
    ) into v_context
      from public.profiles p where p.id = v_report.target_id;
  end if;

  return jsonb_build_object(
    'target_type', v_report.target_type,
    'target_id', v_report.target_id,
    'content', coalesce(v_context, '{}'::jsonb)
  );
end;
$function$;

revoke all on function public.get_vudesk_report_context(uuid)
  from public, anon;
grant execute on function public.get_vudesk_report_context(uuid)
  to authenticated;

create or replace function public.restore_vudesk_report_content(
  p_report_id uuid,
  p_moderator_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_report public.reports%rowtype;
  v_actor uuid := auth.uid();
  v_restored boolean := false;
begin
  if v_actor is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  if p_moderator_notes is not null and char_length(p_moderator_notes) > 2000 then
    raise exception 'Moderator notes are too long.';
  end if;

  select * into v_report
    from public.reports
   where id = p_report_id
   for update;

  if not found then
    raise exception 'Report not found.';
  end if;

  if v_report.target_type = 'job' then
    update public.jobs
       set moderation_hidden = false
     where id = v_report.target_id
       and moderation_hidden = true;
    v_restored := found;

  elsif v_report.target_type = 'profile' then
    update public.profiles
       set moderation_hidden = false
     where id = v_report.target_id
       and moderation_hidden = true
       and account_deleted_at is null;
    v_restored := found;

  elsif v_report.target_type = 'application' then
    update public.job_applications
       set moderation_hidden = false
     where id = v_report.target_id
       and moderation_hidden = true;
    v_restored := found;

  else
    raise exception 'This report type does not support content restoration.';
  end if;

  if not v_restored then
    raise exception 'The reported content is not currently hidden or no longer exists.';
  end if;

  insert into public.moderation_actions
    (moderator_id, report_id, target_type, target_id, action, notes)
  values
    (v_actor, v_report.id, v_report.target_type, v_report.target_id, 'content_restored', p_moderator_notes);
end;
$function$;

revoke all on function public.restore_vudesk_report_content(uuid, text)
  from public, anon;
grant execute on function public.restore_vudesk_report_content(uuid, text)
  to authenticated;

comment on column public.reports.target_profile_id is
  'Durable profile identity of the reported account/content owner; target_user_id remains Auth-linked for suspension actions and may be null after account deletion.';

commit;
