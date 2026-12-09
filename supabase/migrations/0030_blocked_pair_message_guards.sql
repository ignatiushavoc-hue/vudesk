-- Enforce blocks at the database boundary without hiding existing conversations or history.
-- A block prevents new communication; participants retain read access to prior messages.

begin;

create or replace function public.guard_vudesk_blocked_message_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_participant_one uuid;
  v_participant_two uuid;
  v_creator_id uuid;
  v_client_id uuid;
begin
  if tg_table_name = 'conversation_messages' then
    select c.participant_one, c.participant_two
      into v_participant_one, v_participant_two
      from public.conversations c
     where c.id = new.conversation_id;

    if not found then
      raise exception 'This conversation is not available.';
    end if;

    if public.vudesk_users_blocked(v_participant_one, v_participant_two) then
      raise exception 'Messaging is unavailable because one of you has blocked the other.';
    end if;

  elsif tg_table_name = 'commission_messages' then
    select c.creator_id, c.client_profile_id
      into v_creator_id, v_client_id
      from public.commissions c
     where c.id = new.commission_id;

    if not found or v_client_id is null then
      raise exception 'This commission conversation is not available.';
    end if;

    if public.vudesk_users_blocked(v_creator_id, v_client_id) then
      raise exception 'Messaging is unavailable because one of you has blocked the other.';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists conversation_messages_guard_blocked_pair
  on public.conversation_messages;
create trigger conversation_messages_guard_blocked_pair
  before insert on public.conversation_messages
  for each row execute function public.guard_vudesk_blocked_message_insert();

drop trigger if exists commission_messages_guard_blocked_pair
  on public.commission_messages;
create trigger commission_messages_guard_blocked_pair
  before insert on public.commission_messages
  for each row execute function public.guard_vudesk_blocked_message_insert();

-- Keep the policy explicit as well; the trigger also protects SECURITY DEFINER
-- send functions that bypass row-level security.
drop policy if exists "Commission participants can send messages"
  on public.commission_messages;
create policy "Commission participants can send messages"
  on public.commission_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.commissions c
      where c.id = commission_messages.commission_id
        and (c.creator_id = (select auth.uid()) or c.client_profile_id = (select auth.uid()))
        and c.client_profile_id is not null
        and not public.vudesk_users_blocked(c.creator_id, c.client_profile_id)
    )
  );

-- Uploading a new image is part of sending a message. Reading existing images
-- remains available to both conversation participants after a block.
drop policy if exists "Conversation participants can upload message images"
  on storage.objects;
create policy "Conversation participants can upload message images"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'message-media'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
        and not public.vudesk_users_blocked(c.participant_one, c.participant_two)
    )
  );

comment on function public.guard_vudesk_blocked_message_insert() is
  'Rejects new direct and commission messages for blocked pairs while preserving read access to existing history.';

commit;
