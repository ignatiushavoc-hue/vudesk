-- Private image attachments for one-to-one conversations.
begin;

-- Image-only messages need an empty text body; text messages remain capped at 5,000 chars.
alter table public.conversation_messages
  drop constraint if exists conversation_messages_body_check;
alter table public.conversation_messages
  add constraint conversation_messages_body_check
  check (char_length(btrim(body)) between 0 and 5000);

create table if not exists public.conversation_message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.conversation_messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp','image/gif')),
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  created_at timestamptz not null default now()
);

create index if not exists conversation_message_attachments_message_idx
  on public.conversation_message_attachments(message_id);

alter table public.conversation_message_attachments enable row level security;
revoke all on public.conversation_message_attachments from anon, authenticated;
grant select, insert, delete on public.conversation_message_attachments to authenticated;

drop policy if exists "Conversation participants can view message attachments" on public.conversation_message_attachments;
create policy "Conversation participants can view message attachments"
  on public.conversation_message_attachments for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_message_attachments.conversation_id
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
    )
  );

drop policy if exists "Senders can add message attachments" on public.conversation_message_attachments;
create policy "Senders can add message attachments"
  on public.conversation_message_attachments for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversation_messages m
      join public.conversations c on c.id = m.conversation_id
      where m.id = conversation_message_attachments.message_id
        and m.conversation_id = conversation_message_attachments.conversation_id
        and m.sender_id = (select auth.uid())
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
    )
  );

drop policy if exists "Senders can remove message attachment records" on public.conversation_message_attachments;
create policy "Senders can remove message attachment records"
  on public.conversation_message_attachments for delete to authenticated
  using (sender_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('message-media', 'message-media', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Conversation participants can view message images" on storage.objects;
create policy "Conversation participants can view message images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'message-media'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
    )
  );

drop policy if exists "Conversation participants can upload message images" on storage.objects;
create policy "Conversation participants can upload message images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'message-media'
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
    )
  );

drop policy if exists "Senders can delete their message images" on storage.objects;
create policy "Senders can delete their message images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'message-media'
    and (
      exists (
        select 1 from public.conversation_messages m
        where m.id::text = (storage.foldername(name))[2]
          and m.sender_id = (select auth.uid())
      )
      or (
        not exists (
          select 1 from public.conversation_messages m
          where m.id::text = (storage.foldername(name))[2]
        )
        and exists (
          select 1 from public.conversations c
          where c.id::text = (storage.foldername(name))[1]
            and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
        )
      )
    )
  );

comment on table public.conversation_message_attachments is
  'Private image attachments for messages; storage access is restricted to the two conversation participants.';

commit;
