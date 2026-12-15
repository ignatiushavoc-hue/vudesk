-- Allow authenticated users to submit message-body edits.
-- Column-level permission keeps direct updates limited to the body column;
-- RLS and the update trigger enforce sender ownership and immutable fields.
begin;

grant update (body) on table public.conversation_messages to authenticated;

commit;
