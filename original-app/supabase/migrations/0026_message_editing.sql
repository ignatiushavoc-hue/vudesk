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


-- Keep message ownership and placement immutable; only the sender may change the body.
create or replace function public.guard_conversation_message_updates()
returns trigger
language plpgsql
as $function$
begin
  if new.id is distinct from old.id
    or new.conversation_id is distinct from old.conversation_id
    or new.sender_id is distinct from old.sender_id
    or new.created_at is distinct from old.created_at
    or new.reply_to_message_id is distinct from old.reply_to_message_id then
    raise exception 'Message identity and ownership fields cannot be changed';
  end if;

  if new.body is distinct from old.body then
    if old.sender_id <> auth.uid() then
      raise exception 'Only the message sender can edit this message';
    end if;
    new.edited_at := now();
  elsif new.edited_at is distinct from old.edited_at then
    raise exception 'Edited timestamp is managed by the database';
  end if;

  return new;
end;
$function$;

drop trigger if exists guard_conversation_message_updates on public.conversation_messages;
create trigger guard_conversation_message_updates
  before update on public.conversation_messages
  for each row execute function public.guard_conversation_message_updates();

commit;
