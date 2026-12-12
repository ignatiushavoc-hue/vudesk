-- Provide moderators a narrowly scoped view of the item attached to a report.
-- Raw private tables remain protected by their existing RLS policies.

begin;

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
      'created_at', p.created_at
    ) into v_context
      from public.profiles p where p.id = v_report.target_id;
  elsif v_report.target_type = 'application' then
    select jsonb_build_object(
      'introduction', a.introduction,
      'status', a.status,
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
      'body', m.body,
      'created_at', m.created_at,
      'sender_id', m.sender_id,
      'sender_name', p.display_name,
      'conversation_id', m.conversation_id
    ) into v_context
      from public.conversation_messages m
      left join public.profiles p on p.id = m.sender_id
      join public.conversations c on c.id = m.conversation_id
     where m.id = v_report.target_id
       and (c.participant_one = v_report.reporter_id or c.participant_two = v_report.reporter_id);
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

revoke all on function public.get_vudesk_report_context(uuid) from public, anon;
grant execute on function public.get_vudesk_report_context(uuid) to authenticated;

comment on function public.get_vudesk_report_context(uuid) is
  'Returns a limited report-target preview only to provisioned VUDesk moderators; does not grant direct access to private target tables.';

commit;
