-- Open a commission's participants in the same one-to-one inbox used by applications.
-- Blocked users may still open and read their existing conversation; message-send
-- guards remain responsible for preventing new messages while a block is active.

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
   where c.id = p_commission_id;

  if not found or v_client_id is null then
    raise exception 'This commission does not have a linked client account yet.';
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
  'Opens the shared one-to-one inbox for a linked commission. It intentionally does not block opening or reading a conversation when the participants have blocked one another; message-send guards enforce the block.';

commit;
