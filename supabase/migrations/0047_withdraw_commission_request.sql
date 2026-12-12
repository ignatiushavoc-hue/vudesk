-- Let clients withdraw their own unanswered request. This frees the listing for a new request.
begin;

create or replace function public.withdraw_commission_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_client_id uuid;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to withdraw this request.';
  end if;

  select client_id, status
    into v_client_id, v_status
    from public.commission_requests
   where id = p_request_id
   for update;

  if not found or v_client_id <> auth.uid() then
    raise exception 'Request not found or you do not have permission to withdraw it.';
  end if;

  if v_status <> 'submitted' then
    raise exception 'Only unanswered requests can be withdrawn.';
  end if;

  if public.is_vudesk_account_suspended(auth.uid()) then
    raise exception 'This account is currently suspended from VUDesk activity.';
  end if;

  update public.commission_requests
     set status = 'withdrawn'
   where id = p_request_id;
end;
$function$;

revoke all on function public.withdraw_commission_request(uuid) from public, anon;
grant execute on function public.withdraw_commission_request(uuid) to authenticated;

commit;
