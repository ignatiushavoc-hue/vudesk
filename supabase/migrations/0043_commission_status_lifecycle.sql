-- Close terminal commission states and provide one explicit, safe reopen action.
-- Active commissions retain a simple status selector; terminal commissions reopen to Discussion.

begin;

create or replace function public.guard_terminal_commission_status()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if old.status in ('completed', 'declined', 'cancelled', 'expired')
     and new.status is distinct from old.status
     and current_user <> 'postgres' then
    raise exception 'This commission is closed. Use the Reopen commission action to reopen it.';
  end if;

  return new;
end;
$function$;

drop trigger if exists commissions_guard_terminal_status on public.commissions;
create trigger commissions_guard_terminal_status
before update of status on public.commissions
for each row
execute function public.guard_terminal_commission_status();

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

  select creator_id, status
    into v_creator_id, v_status
    from public.commissions
   where id = p_commission_id
   for update;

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

revoke all on function public.guard_terminal_commission_status() from public, anon, authenticated;
revoke all on function public.reopen_commission(uuid) from public, anon;
grant execute on function public.reopen_commission(uuid) to authenticated;

comment on function public.reopen_commission(uuid) is
  'Allows only the commission creator to reopen a terminal commission, returning it to Discussion without altering its payment history.';

commit;
