-- Retire the old commission-specific message table from the client API.
-- Current commission conversations use conversations/conversation_messages.
-- Keep legacy rows intact for now; do not expose them to authenticated clients.

begin;

revoke all on table public.commission_messages from anon, authenticated;

comment on table public.commission_messages is
  'Retired legacy storage. Current commission messaging uses conversations and conversation_messages. Client API access is revoked; records are retained pending any required archival decision.';

commit;
