-- Prevent the SECURITY DEFINER conversation starter from bypassing moderation visibility.
-- Hidden applications, jobs, or participant profiles cannot be used to create or reopen application chats.

begin;

create or replace function public.start_application_conversation(p_application_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_applicant_id uuid;
  v_poster_id uuid;
  v_conversation_id uuid;
  v_one uuid;
  v_two uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to start a conversation.';
  end if;

  select a.applicant_id, j.poster_id
    into v_applicant_id, v_poster_id
    from public.job_applications a
    join public.jobs j on j.id = a.job_id
    join public.profiles applicant_profile on applicant_profile.id = a.applicant_id
    join public.profiles poster_profile on poster_profile.id = j.poster_id
   where a.id = p_application_id
     and a.status <> 'withdrawn'
     and a.moderation_hidden = false
     and j.moderation_hidden = false
     and applicant_profile.moderation_hidden = false
     and applicant_profile.account_deleted_at is null
     and poster_profile.moderation_hidden = false
     and poster_profile.account_deleted_at is null;

  if not found then
    raise exception 'This application is not available for messaging.';
  end if;

  if auth.uid() <> v_applicant_id and auth.uid() <> v_poster_id then
    raise exception 'Only the applicant and job poster can start this conversation.';
  end if;

  v_one := least(v_applicant_id, v_poster_id);
  v_two := greatest(v_applicant_id, v_poster_id);

  insert into public.conversations (participant_one, participant_two, created_by)
  values (v_one, v_two, auth.uid())
  on conflict (participant_one, participant_two) do nothing;

  select c.id into v_conversation_id
    from public.conversations c
   where c.participant_one = v_one
     and c.participant_two = v_two;

  insert into public.conversation_applications (conversation_id, application_id, linked_by)
  values (v_conversation_id, p_application_id, auth.uid())
  on conflict (application_id) do nothing;

  if not exists (
    select 1 from public.conversation_applications ca
    where ca.conversation_id = v_conversation_id
      and ca.application_id = p_application_id
  ) then
    raise exception 'This application is already linked to another conversation.';
  end if;

  return v_conversation_id;
end;
$function$;

revoke all on function public.start_application_conversation(uuid) from public, anon;
grant execute on function public.start_application_conversation(uuid) to authenticated;

commit;
