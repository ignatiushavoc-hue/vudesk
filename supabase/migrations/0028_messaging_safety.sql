-- VUDesk messaging safety: user blocks and private user/message reports.
-- Apply after migration 0027.

begin;

alter table public.reports
  drop constraint if exists reports_target_type_check;
alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('job', 'profile', 'application', 'user', 'message'));

alter table public.reports
  add column if not exists target_message_body text,
  add column if not exists target_conversation_id uuid;

create or replace function public.prepare_vudesk_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_target_user_id uuid;
  v_target_exists boolean := false;
  v_recent_count integer;
  v_message_body text;
  v_conversation_id uuid;
  v_message_sender_id uuid;
begin
  if auth.uid() is null or new.reporter_id <> auth.uid() then
    raise exception 'You can only submit a report from your own account.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 17));
  select count(*)::integer into v_recent_count from public.reports r
   where r.reporter_id = auth.uid() and r.created_at > now() - interval '24 hours';
  if v_recent_count >= 5 then raise exception 'Report limit reached. Try again later.'; end if;
  if exists (
    select 1 from public.reports r where r.reporter_id = auth.uid()
      and r.target_type = new.target_type and r.target_id = new.target_id
      and r.created_at > now() - interval '24 hours'
  ) then raise exception 'You have already reported this recently.'; end if;

  if new.target_type = 'job' then
    select j.poster_id into v_target_user_id from public.jobs j
     where j.id = new.target_id and j.status <> 'draft';
    v_target_exists := found;
  elsif new.target_type in ('profile', 'user') then
    select p.id into v_target_user_id from public.profiles p where p.id = new.target_id;
    v_target_exists := found;
  elsif new.target_type = 'application' then
    select a.applicant_id into v_target_user_id from public.job_applications a where a.id = new.target_id;
    v_target_exists := found;
  elsif new.target_type = 'message' then
    select m.body, m.conversation_id, m.sender_id
      into v_message_body, v_conversation_id, v_message_sender_id
      from public.conversation_messages m where m.id = new.target_id;
    v_target_exists := found;
    if v_target_exists then
      if not exists (
        select 1 from public.conversations c where c.id = v_conversation_id
          and (c.participant_one = auth.uid() or c.participant_two = auth.uid())
      ) then raise exception 'You cannot report a message outside your conversations.'; end if;
      v_target_user_id := v_message_sender_id;
      new.target_message_body := v_message_body;
      new.target_conversation_id := v_conversation_id;
    end if;
  end if;
  if not v_target_exists then raise exception 'The item you are trying to report could not be found.'; end if;
  if v_target_user_id = auth.uid() then raise exception 'You cannot report your own content.'; end if;

  new.target_user_id := v_target_user_id;
  new.status := 'pending';
  new.moderator_notes := null;
  new.resolved_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$function$;

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_blocks_distinct_users check (blocker_id <> blocked_id),
  constraint user_blocks_unique_pair unique (blocker_id, blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id, blocker_id);

alter table public.user_blocks enable row level security;
revoke all on table public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;

drop policy if exists "Users can view blocks they created" on public.user_blocks;
create policy "Users can view blocks they created" on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "Users can block other accounts" on public.user_blocks;
create policy "Users can block other accounts" on public.user_blocks
  for insert to authenticated with check (
    blocker_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
  );
drop policy if exists "Users can unblock accounts they blocked" on public.user_blocks;
create policy "Users can unblock accounts they blocked" on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

create or replace function public.vudesk_users_blocked(p_user_one uuid, p_user_two uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (
    select 1 from public.user_blocks b
     where (b.blocker_id = p_user_one and b.blocked_id = p_user_two)
        or (b.blocker_id = p_user_two and b.blocked_id = p_user_one)
  );
$function$;
revoke all on function public.vudesk_users_blocked(uuid, uuid) from public, anon;
grant execute on function public.vudesk_users_blocked(uuid, uuid) to authenticated;

create or replace function public.guard_vudesk_conversation_block()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if public.vudesk_users_blocked(new.participant_one, new.participant_two) then
    raise exception 'Messaging is unavailable between these accounts.';
  end if;
  return new;
end;
$function$;
drop trigger if exists conversations_guard_blocked_pair on public.conversations;
create trigger conversations_guard_blocked_pair before insert on public.conversations
  for each row execute function public.guard_vudesk_conversation_block();

drop policy if exists "Conversation participants can send messages" on public.conversation_messages;
create policy "Conversation participants can send messages" on public.conversation_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
       where c.id = conversation_messages.conversation_id
         and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
         and not public.vudesk_users_blocked(c.participant_one, c.participant_two)
    )
  );

-- Blocking also prevents new contact requests and disconnects existing contact sharing.
create or replace function public.guard_vudesk_contact_request_block()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if public.vudesk_users_blocked(new.requester_id, new.recipient_id) then
    raise exception 'Contact requests are unavailable between these accounts.';
  end if;
  return new;
end;
$function$;
drop trigger if exists contact_requests_guard_blocked_pair on public.contact_requests;
create trigger contact_requests_guard_blocked_pair before insert on public.contact_requests
  for each row execute function public.guard_vudesk_contact_request_block();

create or replace function public.disconnect_vudesk_blocked_contacts()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  update public.contact_requests
     set status = 'cancelled', responded_at = now()
   where status = 'pending'
     and ((requester_id = new.blocker_id and recipient_id = new.blocked_id)
       or (requester_id = new.blocked_id and recipient_id = new.blocker_id));

  update public.contact_requests
     set disconnected_at = now()
   where status = 'accepted' and disconnected_at is null
     and ((requester_id = new.blocker_id and recipient_id = new.blocked_id)
       or (requester_id = new.blocked_id and recipient_id = new.blocker_id));
  return new;
end;
$function$;
drop trigger if exists user_blocks_disconnect_contacts on public.user_blocks;
create trigger user_blocks_disconnect_contacts after insert on public.user_blocks
  for each row execute function public.disconnect_vudesk_blocked_contacts();

drop policy if exists "Connected users can view enabled contact methods" on public.user_contact_methods;
create policy "Connected users can view enabled contact methods"
  on public.user_contact_methods for select to authenticated
  using (
    is_enabled
    and not public.vudesk_users_blocked((select auth.uid()), user_contact_methods.user_id)
    and exists (
      select 1 from public.contact_requests cr
       where cr.status = 'accepted' and cr.disconnected_at is null
         and ((cr.requester_id = (select auth.uid()) and cr.recipient_id = user_contact_methods.user_id)
           or (cr.recipient_id = (select auth.uid()) and cr.requester_id = user_contact_methods.user_id))
    )
  );

comment on table public.user_blocks is 'Private directional account blocks. A blocked pair cannot send messages or create new conversations.';
comment on column public.reports.target_message_body is 'Immutable message-content snapshot captured when a message report is submitted.';
comment on column public.reports.target_conversation_id is 'Conversation associated with a reported message.';

commit;
