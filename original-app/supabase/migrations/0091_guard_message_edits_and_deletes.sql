-- Close the remaining direct message mutation paths for hidden/deleted accounts.
-- 0090 already protects reads, sends and read receipts; edit/delete policies are separate.

begin;

drop policy if exists "Senders can edit their own messages" on public.conversation_messages;
create policy "Senders can edit their own messages"
  on public.conversation_messages
  for update
  to authenticated
  using (
    sender_id = (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  )
  with check (
    sender_id = (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  );

drop policy if exists "Senders can delete their own messages" on public.conversation_messages;
create policy "Senders can delete their own messages"
  on public.conversation_messages
  for delete
  to authenticated
  using (
    sender_id = (select auth.uid())
    and public.vudesk_can_access_conversation(conversation_id)
  );

commit;
