-- Retire the obsolete message-image attachment subsystem.
-- VUDesk messaging supports text and external links only.
-- The attachment table was verified empty, and no other database functions
-- reference the legacy send_message_with_attachments RPC.

create or replace function public.enforce_conversation_message_content()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if char_length(btrim(coalesce(new.body, ''))) = 0 then
    raise exception 'Write a message.';
  end if;

  return new;
end;
$function$;

drop function if exists public.send_message_with_attachments(
  uuid,
  uuid,
  text,
  uuid,
  jsonb
);

drop table if exists public.conversation_message_attachments;
