-- VUDesk one-to-one messaging.
-- Conversations are shared by two users and can be associated with multiple applications.
-- Requires migrations 0001-0019.

begin;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one uuid not null references auth.users (id) on delete cascade,
  participant_two uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  constraint conversations_distinct_participants check (participant_one < participant_two),
  constraint conversations_unique_pair unique (participant_one, participant_two)
);

create index if not exists conversations_participant_one_idx
  on public.conversations (participant_one, last_message_at desc nulls last);
create index if not exists conversations_participant_two_idx
  on public.conversations (participant_two, last_message_at desc nulls last);

create table if not exists public.conversation_applications (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  application_id uuid not null references public.job_applications (id) on delete cascade,
  linked_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (conversation_id, application_id),
  constraint conversation_applications_one_conversation_per_application unique (application_id)
);

create index if not exists conversation_applications_application_idx
  on public.conversation_applications (application_id);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists conversation_messages_timeline_idx
  on public.conversation_messages (conversation_id, created_at desc);
create index if not exists conversation_messages_unread_idx
  on public.conversation_messages (conversation_id, created_at desc)
  where read_at is null;

alter table public.conversations enable row level security;
alter table public.conversation_applications enable row level security;
alter table public.conversation_messages enable row level security;

revoke all on table public.conversations from anon, authenticated;
revoke all on table public.conversation_applications from anon, authenticated;
revoke all on table public.conversation_messages from anon, authenticated;

grant select on public.conversations to authenticated;
grant select on public.conversation_applications to authenticated;
grant select, insert on public.conversation_messages to authenticated;
grant update (read_at) on public.conversation_messages to authenticated;

drop policy if exists "Conversation participants can view conversations" on public.conversations;
create policy "Conversation participants can view conversations"
  on public.conversations for select to authenticated
  using (
    participant_one = (select auth.uid())
    or participant_two = (select auth.uid())
  );

drop policy if exists "Conversation participants can view application links" on public.conversation_applications;
create policy "Conversation participants can view application links"
  on public.conversation_applications for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_applications.conversation_id
        and (
          c.participant_one = (select auth.uid())
          or c.participant_two = (select auth.uid())
        )
    )
  );

drop policy if exists "Conversation participants can view messages" on public.conversation_messages;
create policy "Conversation participants can view messages"
  on public.conversation_messages for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
        and (
          c.participant_one = (select auth.uid())
          or c.participant_two = (select auth.uid())
        )
    )
  );

drop policy if exists "Conversation participants can send messages" on public.conversation_messages;
create policy "Conversation participants can send messages"
  on public.conversation_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
        and (
          c.participant_one = (select auth.uid())
          or c.participant_two = (select auth.uid())
        )
    )
  );

drop policy if exists "Recipients can mark messages as read" on public.conversation_messages;
create policy "Recipients can mark messages as read"
  on public.conversation_messages for update to authenticated
  using (
    sender_id <> (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
        and (
          c.participant_one = (select auth.uid())
          or c.participant_two = (select auth.uid())
        )
    )
  )
  with check (
    sender_id <> (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_messages.conversation_id
        and (
          c.participant_one = (select auth.uid())
          or c.participant_two = (select auth.uid())
        )
    )
  );

-- Start or reopen the same one-to-one conversation from an application.
-- Either the applicant or the job poster may initiate it.
create or replace function public.start_application_conversation(p_application_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_applicant_id uuid;
  v_poster_id uuid;
  v_conversation_id uuid;
  v_one uuid;
  v_two uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to start a conversation.';
  end if;

  select a.applicant_id, j.poster_id
    into v_applicant_id, v_poster_id
    from public.job_applications a
    join public.jobs j on j.id = a.job_id
   where a.id = p_application_id
     and a.status <> 'withdrawn';

  if not found then
    raise exception 'This application is not available for messaging.';
  end if;

  if auth.uid() <> v_applicant_id and auth.uid() <> v_poster_id then
    raise exception 'Only the applicant and job poster can start this conversation.';
  end if;

  v_one := least(v_applicant_id, v_poster_id);
  v_two := greatest(v_applicant_id, v_poster_id);

  insert into public.conversations (participant_one, participant_two, created_by)
  values (v_one, v_two, auth.uid())
  on conflict (participant_one, participant_two) do nothing;

  select c.id into v_conversation_id
    from public.conversations c
   where c.participant_one = v_one
     and c.participant_two = v_two;

  insert into public.conversation_applications (conversation_id, application_id, linked_by)
  values (v_conversation_id, p_application_id, auth.uid())
  on conflict (application_id) do nothing;

  if not exists (
    select 1 from public.conversation_applications ca
    where ca.conversation_id = v_conversation_id
      and ca.application_id = p_application_id
  ) then
    raise exception 'This application is already linked to another conversation.';
  end if;

  return v_conversation_id;
end;
$function$;

revoke all on function public.start_application_conversation(uuid) from public, anon;
grant execute on function public.start_application_conversation(uuid) to authenticated;

-- Keep inbox ordering current whenever a message is sent.
create or replace function public.update_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.conversations
     set last_message_at = new.created_at
   where id = new.conversation_id;
  return new;
end;
$function$;

drop trigger if exists conversation_messages_update_last_message on public.conversation_messages;
create trigger conversation_messages_update_last_message
  after insert on public.conversation_messages
  for each row execute function public.update_conversation_last_message();

-- Notify the other participant when a new message arrives.
alter table public.notifications
  drop constraint if exists notifications_notification_type_check;
alter table public.notifications
  add constraint notifications_notification_type_check
  check (notification_type in (
    'new_application',
    'application_viewed',
    'application_shortlisted',
    'application_awaiting_response',
    'application_declined',
    'contact_request_received',
    'contact_request_accepted',
    'contact_request_declined',
    'contact_request_expired',
    'job_expired',
    'job_reopened',
    'new_message'
  ));

create or replace function public.notify_conversation_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_recipient_id uuid;
  v_sender_name text;
begin
  select case
           when c.participant_one = new.sender_id then c.participant_two
           else c.participant_one
         end
    into v_recipient_id
    from public.conversations c
   where c.id = new.conversation_id;

  select coalesce(nullif(btrim(p.display_name), ''), 'Someone')
    into v_sender_name
    from public.profiles p
   where p.id = new.sender_id;

  insert into public.notifications
    (recipient_id, actor_id, notification_type, title, body, data)
  values (
    v_recipient_id,
    new.sender_id,
    'new_message',
    'New message',
    coalesce(v_sender_name, 'Someone') || ' sent you a message.',
    jsonb_build_object(
      'conversation_id', new.conversation_id,
      'message_id', new.id
    )
  );

  return new;
end;
$function$;

drop trigger if exists conversation_messages_notify on public.conversation_messages;
create trigger conversation_messages_notify
  after insert on public.conversation_messages
  for each row execute function public.notify_conversation_message();

comment on table public.conversations is
  'Private one-to-one conversations. A pair of users shares one conversation across their applications.';
comment on table public.conversation_messages is
  'Private messages visible only to the two participants.';
comment on table public.conversation_applications is
  'Applications that provide context for a one-to-one conversation.';

commit;
