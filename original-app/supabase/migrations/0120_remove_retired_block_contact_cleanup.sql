-- Remove the legacy block cleanup trigger after mutual contact sharing was retired.
-- The trigger still referenced contact_requests and user_contact_methods, both
-- dropped by 0114_retire_mutual_contact_sharing.sql. Its failure rolled back
-- otherwise valid inserts into user_blocks.

begin;

drop trigger if exists user_blocks_disconnect_contacts on public.user_blocks;
drop function if exists public.disconnect_vudesk_blocked_contacts();

commit;
