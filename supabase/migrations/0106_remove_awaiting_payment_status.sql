-- Remove the payment-dependent commission status.
-- Existing projects in this state return to Discussion; no payment records are retained.

begin;

update public.commissions
set status = 'discussion'
where status = 'awaiting_payment';

alter table public.commissions
  drop constraint if exists commissions_status_check;

alter table public.commissions
  add constraint commissions_status_check
  check (status in (
    'request_submitted',
    'under_review',
    'creator_selected',
    'discussion',
    'in_progress',
    'revision_requested',
    'paused',
    'ready_for_delivery',
    'completed',
    'declined',
    'cancelled',
    'expired'
  ));

commit;
