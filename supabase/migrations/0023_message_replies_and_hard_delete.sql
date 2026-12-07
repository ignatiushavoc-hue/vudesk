-- VUDesk message replies and sender-controlled hard deletion.
-- Deletion removes the message row entirely; no tombstone is retained.
-- Requires the existing messaging schema (migrations 0020+).

begin;

alter table public.conversation_messages
  add column if not exists reply_to_message_id uuid
  references public.conversation_messages (id) on delete cascade;

create index if not exists conversation_messages_reply_idx
  on public.conversation_messages (reply_to_message_id)
  where reply_to_message_id is not null;

grant delete on public.conversation_messages to authenticated;

drop policy if exists "Senders can delete their own messages" on public.conversation_messages;
create policy "Senders can delete their own messages"
  on public.conversation_messages
  for delete
  to authenticated
  using (
    sender_id = (select auth.uid())
    and exists (
      select 1
        from public.conversations c
       where c.id = conversation_messages.conversation_id
         and (
           c.participant_one = (select auth.uid())
           or c.participant_two = (select auth.uid())
         )
    )
  );

-- Keep inbox ordering correct after a message (or a replied-to message and
-- its dependent replies) is permanently deleted.
create or replace function public.refresh_conversation_last_message_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.conversations c
     set last_message_at = (
       select max(m.created_at)
         from public.conversation_messages m
        where m.conversation_id = old.conversation_id
     )
   where c.id = old.conversation_id;

  return old;
end;
$function$;

drop trigger if exists conversation_messages_refresh_last_message_after_delete
  on public.conversation_messages;

create trigger conversation_messages_refresh_last_message_after_delete
  after delete on public.conversation_messages
  for each row
  execute function public.refresh_conversation_last_message_after_delete();

comment on column public.conversation_messages.reply_to_message_id is
  'Optional parent message for an in-conversation reply. Deleting the parent permanently deletes dependent replies.';

commit;
