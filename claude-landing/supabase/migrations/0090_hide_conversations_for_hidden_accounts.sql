-- Enforce moderation visibility on existing inbox access, not only conversation-opening RPCs.
-- Both participants must remain visible and undeleted to read or use a conversation.

begin;

create or replace function public.vudesk_can_access_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.conversations c
      join public.profiles participant_one
        on participant_one.id = c.participant_one
      join public.profiles participant_two
        on participant_two.id = c.participant_two
     where c.id = p_conversation_id
       and auth.uid() is not null
       and auth.uid() in (c.participant_one, c.participant_two)
       and participant_one.moderation_hidden = false
       and participant_one.account_deleted_at is null
       and participant_two.moderation_hidden = false
       and participant_two.account_deleted_at is null
  );
$function$;

revoke all on function public.vudesk_can_access_conversation(uuid) from public, anon;
grant execute on function public.vudesk_can_access_conversation(uuid) to authenticated;

drop policy if exists "Conversation participants can view conversations" on public.conversations;
create policy "Conversation participants can view conversations"
  on public.conversations for select to authenticated
  using (public.vudesk_can_access_conversation(id));

drop policy if exists "Conversation participants can view application links" on public.conversation_applications;
create policy "Conversation participants can view application links"
  on public.conversation_applications for select to authenticated
  using (public.vudesk_can_access_conversation(conversation_id));

drop policy if exists "Conversation participants can view messages" on public.conversation_messages;
create policy "Conversation participants can view messages"
  on public.conversation_messages for select to authenticated
  using (public.vudesk_can_access_conversation(conversation_id));

drop policy if exists "Conversation participants can send messages" on public.conversation_messages;
create policy "Conversation participants can send messages"
  on public.conversation_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  );

drop policy if exists "Recipients can mark messages as read" on public.conversation_messages;
create policy "Recipients can mark messages as read"
  on public.conversation_messages for update to authenticated
  using (
    sender_id <> (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  )
  with check (
    sender_id <> (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  );

comment on function public.vudesk_can_access_conversation(uuid) is
  'Allows a conversation participant to access the inbox only while both participant profiles remain visible and undeleted. Pair blocking remains enforced by message-send guards.';

commit;
