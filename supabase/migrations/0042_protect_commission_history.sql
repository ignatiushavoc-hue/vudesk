-- Protect commission records and payment history from direct client-side deletion/editing.
-- The current workspace has no delete/edit workflow; payment entries are an audit-style ledger.

begin;

revoke delete on table public.commissions from authenticated;

revoke update, delete on table public.commission_payments from authenticated;

comment on table public.commission_payments is
  'Creator-private record of payments/refunds exchanged directly between participants. Entries are append-only for authenticated clients; VUDesk does not process funds.';

commit;
