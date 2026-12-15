-- Remove creator/client payment logging. VUDesk only needs to track payments made to VUDesk itself.
-- This permanently deletes the legacy manual payment/refund ledger.

begin;

drop table if exists public.commission_payments;

commit;
