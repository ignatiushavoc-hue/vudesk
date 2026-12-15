-- Apply suspension checks to commission workspace creation as well as edits.
-- Existing records remain readable and may still be deleted by their owner.
begin;

drop trigger if exists commissions_block_suspended_actor on public.commissions;

create trigger commissions_block_suspended_actor
  before insert or update on public.commissions
  for each row
  execute function public.guard_suspended_vudesk_actor();

comment on trigger commissions_block_suspended_actor on public.commissions is
  'Suspended accounts cannot create or modify commission workspace records; deletion remains available.';

commit;
