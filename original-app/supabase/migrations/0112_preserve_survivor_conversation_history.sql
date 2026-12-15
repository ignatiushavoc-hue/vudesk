-- A hidden/deleted participant must lose inbox access, but the surviving
-- participant should retain read access to shared conversation history.
-- Neither side may send new messages if the other account is hidden/deleted
-- or the pair is blocked.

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
      join public.profiles viewer
        on viewer.id = auth.uid()
     where c.id = p_conversation_id
       and auth.uid() is not null
       and auth.uid() in (c.participant_one, c.participant_two)
       and viewer.moderation_hidden = false
       and viewer.account_deleted_at is null
  );
$function$;

create or replace function public.vudesk_can_send_message(p_conversation_id uuid)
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
       and not public.vudesk_users_blocked(c.participant_one, c.participant_two)
  );
$function$;

revoke all on function public.vudesk_can_access_conversation(uuid)
  from public, anon;
grant execute on function public.vudesk_can_access_conversation(uuid)
  to authenticated;

revoke all on function public.vudesk_can_send_message(uuid)
  from public, anon;
grant execute on function public.vudesk_can_send_message(uuid)
  to authenticated;

drop policy if exists "Conversation participants can send messages"
  on public.conversation_messages;

create policy "Conversation participants can send messages"
  on public.conversation_messages
  for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.vudesk_can_send_message(conversation_id)
  );

comment on function public.vudesk_can_access_conversation(uuid) is
  'Allows a visible, non-deleted participant to read their conversation history even if the other participant is hidden or deleted.';

comment on function public.vudesk_can_send_message(uuid) is
  'Allows new messages only while both participants are visible, undeleted, and not blocked.';

commit;
