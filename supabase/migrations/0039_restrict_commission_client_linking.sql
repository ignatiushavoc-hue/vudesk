-- Prevent creators from bypassing commission invitations by directly
-- assigning client_profile_id or changing system-managed commission fields.
-- The SECURITY DEFINER invite RPC remains the only client-linking path.

begin;

revoke insert, update on table public.commissions from authenticated;

grant insert (
  creator_id,
  title,
  description,
  client_name,
  client_imvu_username,
  amount,
  currency,
  due_date
) on public.commissions to authenticated;

grant update (
  title,
  description,
  client_name,
  client_imvu_username,
  status,
  amount,
  currency,
  due_date,
  delivery_url
) on public.commissions to authenticated;

comment on column public.commissions.client_profile_id is
  'Linked only through accept_commission_invite(); authenticated clients cannot set this column directly.';

commit;
