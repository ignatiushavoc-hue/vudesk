-- Prevent hidden or deleted creators from reopening legacy commissions.
-- Existing commission records and payment history remain untouched.

begin;

create or replace function public.reopen_commission(p_commission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_creator_id uuid;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to reopen this commission.';
  end if;

  select c.creator_id, c.status
    into v_creator_id, v_status
    from public.commissions c
    join public.profiles p
      on p.id = c.creator_id
     and p.moderation_hidden = false
     and p.account_deleted_at is null
   where c.id = p_commission_id
   for update of c;

  if not found or v_creator_id <> auth.uid() then
    raise exception 'Commission not found or you do not have permission to reopen it.';
  end if;

  if v_status not in ('completed', 'declined', 'cancelled', 'expired') then
    raise exception 'Only closed commissions can be reopened.';
  end if;

  update public.commissions
     set status = 'discussion'
   where id = p_commission_id;
end;
$function$;

revoke all on function public.reopen_commission(uuid) from public, anon;
grant execute on function public.reopen_commission(uuid) to authenticated;

comment on function public.reopen_commission(uuid) is
  'Allows only a visible, undeleted commission creator to reopen a terminal commission, returning it to Discussion without altering payment history.';

commit;
