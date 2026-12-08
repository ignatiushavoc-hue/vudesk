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

-- Storage objects and buckets must be removed through the Supabase Storage API,
-- never by deleting directly from storage.objects or storage.buckets.
drop policy if exists "Conversation participants can view message images" on storage.objects;
drop policy if exists "Conversation participants can upload message images" on storage.objects;
drop policy if exists "Senders can delete their message images" on storage.objects;

drop table if exists public.conversation_message_attachments;

-- Restore the non-empty message body rule for ordinary text messages.
alter table public.conversation_messages
  drop constraint if exists conversation_messages_body_check;
alter table public.conversation_messages
  add constraint conversation_messages_body_check
  check (char_length(btrim(body)) between 1 and 5000);

commit;
