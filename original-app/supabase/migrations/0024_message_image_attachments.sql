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


-- Reject empty messages unless at least one image attachment is committed with them.
create or replace function public.enforce_conversation_message_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if char_length(btrim(coalesce(new.body, ''))) = 0
     and not exists (
       select 1 from public.conversation_message_attachments a
       where a.message_id = new.id
     ) then
    raise exception 'Write a message or attach an image.';
  end if;
  return new;
end;
$function$;

drop trigger if exists conversation_messages_require_content on public.conversation_messages;
create constraint trigger conversation_messages_require_content
  after insert or update on public.conversation_messages
  deferrable initially deferred
  for each row execute function public.enforce_conversation_message_content();

-- Insert the message and its attachment metadata atomically, so a failed
-- image send never creates a notification for a message that is rolled back.
create or replace function public.send_message_with_attachments(
  p_message_id uuid,
  p_conversation_id uuid,
  p_body text,
  p_reply_to_message_id uuid,
  p_attachments jsonb
)
returns public.conversation_messages
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_message public.conversation_messages;
  v_attachment jsonb;
  v_path text;
  v_type text;
  v_size bigint;
  v_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Sign in to send a message.';
  end if;

  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (c.participant_one = auth.uid() or c.participant_two = auth.uid())
  ) then
    raise exception 'This conversation is not available.';
  end if;

  if char_length(btrim(coalesce(p_body, ''))) > 5000 then
    raise exception 'Message text is too long.';
  end if;

  if jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 5 then
    raise exception 'Attach up to five images per message.';
  end if;

  if char_length(btrim(coalesce(p_body, ''))) = 0
     and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'Write a message or attach an image.';
  end if;

  if p_reply_to_message_id is not null and not exists (
    select 1 from public.conversation_messages m
    where m.id = p_reply_to_message_id and m.conversation_id = p_conversation_id
  ) then
    raise exception 'The message being replied to is unavailable.';
  end if;

  for v_attachment in
    select value from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb))
  loop
    v_count := v_count + 1;
    v_path := v_attachment ->> 'storage_path';
    v_type := v_attachment ->> 'content_type';
    v_size := (v_attachment ->> 'file_size')::bigint;

    if v_path is null
       or v_path not like p_conversation_id::text || '/' || p_message_id::text || '/%'
       or v_type not in ('image/jpeg','image/png','image/webp','image/gif')
       or v_size < 1 or v_size > 10485760
       or not exists (
         select 1 from storage.objects o
         where o.bucket_id = 'message-media'
           and o.name = v_path
           and o.owner_id = auth.uid()::text
       ) then
      raise exception 'An image attachment is invalid or unavailable.';
    end if;
  end loop;

  insert into public.conversation_messages
    (id, conversation_id, sender_id, body, reply_to_message_id)
  values
    (p_message_id, p_conversation_id, auth.uid(), coalesce(p_body, ''), p_reply_to_message_id)
  returning * into v_message;

  for v_attachment in
    select value from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb))
  loop
    insert into public.conversation_message_attachments
      (message_id, conversation_id, sender_id, storage_path, file_name, content_type, file_size)
    values
      (p_message_id, p_conversation_id, auth.uid(),
       v_attachment ->> 'storage_path',
       left(coalesce(nullif(v_attachment ->> 'file_name', ''), 'image'), 255),
       v_attachment ->> 'content_type',
       (v_attachment ->> 'file_size')::bigint);
  end loop;

  return v_message;
end;
$function$;

revoke all on function public.send_message_with_attachments(uuid,uuid,text,uuid,jsonb) from public, anon;
grant execute on function public.send_message_with_attachments(uuid,uuid,text,uuid,jsonb) to authenticated;

comment on table public.conversation_message_attachments is
  'Private image attachments for messages; storage access is restricted to the two conversation participants.';

commit;
