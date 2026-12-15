-- Prevent opening commission conversations for moderated-hidden or deleted accounts.
-- Blocking remains a send restriction; it does not prevent opening or reading chat history.

begin;

create or replace function public.start_commission_conversation(p_commission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator_id uuid;
  v_client_id uuid;
  v_one uuid;
  v_two uuid;
  v_conversation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to open this commission conversation.';
  end if;

  select c.creator_id, c.client_profile_id
    into v_creator_id, v_client_id
    from public.commissions c
    join public.profiles creator_profile
      on creator_profile.id = c.creator_id
    join public.profiles client_profile
      on client_profile.id = c.client_profile_id
   where c.id = p_commission_id
     and c.client_profile_id is not null
     and creator_profile.moderation_hidden = false
     and creator_profile.account_deleted_at is null
     and client_profile.moderation_hidden = false
     and client_profile.account_deleted_at is null;

  if not found then
    raise exception 'This commission conversation is not available.';
  end if;

  if auth.uid() <> v_creator_id and auth.uid() <> v_client_id then
    raise exception 'Only the creator and linked client can open this conversation.';
  end if;

  v_one := least(v_creator_id, v_client_id);
  v_two := greatest(v_creator_id, v_client_id);

  insert into public.conversations (participant_one, participant_two, created_by)
  values (v_one, v_two, auth.uid())
  on conflict (participant_one, participant_two) do nothing;

  select c.id
    into v_conversation_id
    from public.conversations c
   where c.participant_one = v_one
     and c.participant_two = v_two;

  if v_conversation_id is null then
    raise exception 'Could not open this conversation. Try again.';
  end if;

  return v_conversation_id;
end;
$function$;

revoke all on function public.start_commission_conversation(uuid) from public, anon;
grant execute on function public.start_commission_conversation(uuid) to authenticated;

comment on function public.start_commission_conversation(uuid) is
  'Opens the shared one-to-one inbox for a linked commission only while both participant accounts remain visible and undeleted. Blocking does not prevent opening or reading existing chat history; message-send guards enforce blocks.';

commit;
