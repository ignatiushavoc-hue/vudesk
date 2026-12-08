-- Remove message image uploads and return messaging to text + links only.
begin;

-- Any image-only messages become a readable text record before attachment data is removed.
update public.conversation_messages
set body = 'Attachment removed.'
where char_length(btrim(coalesce(body, ''))) = 0
  and exists (
    select 1
    from public.conversation_message_attachments a
    where a.message_id = conversation_messages.id
  );

drop trigger if exists conversation_messages_require_content on public.conversation_messages;
drop function if exists public.enforce_conversation_message_content();
drop function if exists public.send_message_with_attachments(uuid, uuid, text, uuid, jsonb);

-- Remove stored objects first so the private bucket can be deleted.
delete from storage.objects where bucket_id = 'message-media';
delete from storage.buckets where id = 'message-media';

drop table if exists public.conversation_message_attachments;

-- Restore the non-empty message body rule for ordinary text messages.
alter table public.conversation_messages
  drop constraint if exists conversation_messages_body_check;
alter table public.conversation_messages
  add constraint conversation_messages_body_check
  check (char_length(btrim(body)) between 1 and 5000);

commit;
