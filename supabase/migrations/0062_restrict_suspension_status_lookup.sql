-- 0062_restrict_suspension_status_lookup.sql
-- Prevent authenticated users from probing whether arbitrary accounts are suspended.
-- Existing application policies and workflow guards only check auth.uid(); moderators
-- retain access to other accounts through the dedicated moderation functions.

begin;

create or replace function public.is_vudesk_account_suspended(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and p_user_id is distinct from auth.uid()
     and not public.is_vudesk_moderator() then
    raise exception 'You can only check your own account status.';
  end if;

  if p_user_id is null then
    return false;
  end if;

  return exists (
    select 1
      from public.account_suspensions s
     where s.user_id = p_user_id
       and s.lifted_at is null
       and (s.expires_at is null or s.expires_at > now())
  );
end;
$function$;

revoke all on function public.is_vudesk_account_suspended(uuid) from public, anon;
grant execute on function public.is_vudesk_account_suspended(uuid) to authenticated;

comment on function public.is_vudesk_account_suspended(uuid) is
  'Checks the caller account suspension state; only provisioned moderators and service_role may check another account.';

commit;
