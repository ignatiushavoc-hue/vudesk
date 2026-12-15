-- 0063_restrict_block_status_lookup.sql
-- A signed-in user may only inspect block status for a pair involving themselves.
-- This preserves inbox checks and trigger enforcement while preventing account-pair probing.

begin;

create or replace function public.vudesk_users_blocked(p_user_one uuid, p_user_two uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and (
       auth.uid() is null
       or (
         p_user_one is distinct from auth.uid()
         and p_user_two is distinct from auth.uid()
       )
     ) then
    raise exception 'You can only check block status for a conversation involving your account.';
  end if;

  if p_user_one is null or p_user_two is null then
    return false;
  end if;

  return exists (
    select 1
      from public.user_blocks b
     where (b.blocker_id = p_user_one and b.blocked_id = p_user_two)
        or (b.blocker_id = p_user_two and b.blocked_id = p_user_one)
  );
end;
$function$;

revoke all on function public.vudesk_users_blocked(uuid, uuid) from public, anon;
grant execute on function public.vudesk_users_blocked(uuid, uuid) to authenticated;

comment on function public.vudesk_users_blocked(uuid, uuid) is
  'Checks whether a pair is blocked only when the caller is one of the two accounts; service_role may check any pair.';

commit;
