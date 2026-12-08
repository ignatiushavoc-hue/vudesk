-- Allow message senders to edit their own messages.
begin;

alter table public.conversation_messages
  add column if not exists edited_at timestamptz;

drop policy if exists "Senders can edit their own messages" on public.conversation_messages;
create policy "Senders can edit their own messages"
  on public.conversation_messages
  for update
  to authenticated
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid());

commit;
