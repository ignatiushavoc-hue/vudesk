-- Prevent suspended creators from changing commission payment records.
-- Keep reads and user-initiated deletion available.

begin;

drop trigger if exists commission_payments_block_suspended_actor on public.commission_payments;
create trigger commission_payments_block_suspended_actor
  before insert or update on public.commission_payments
  for each row
  execute function public.guard_suspended_vudesk_actor();

comment on trigger commission_payments_block_suspended_actor on public.commission_payments is
  'Rejects new or modified commission payment records from suspended authenticated actors.';

commit;
