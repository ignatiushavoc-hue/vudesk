-- Restrict privacy-sensitive helper RPCs to checks involving the caller.
-- These functions remain usable by RLS policies and workflow triggers.

begin;

create or replace function public.is_vudesk_account_suspended(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return exists (
      select 1
        from public.account_suspensions s
       where s.user_id = p_user_id
         and s.lifted_at is null
         and (s.expires_at is null or s.expires_at > now())
    );
  end if;

  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'You can only check your own account status.';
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
       or (p_user_one is distinct from auth.uid() and p_user_two is distinct from auth.uid())
     ) then
    raise exception 'You can only check a block involving your own account.';
  end if;

  return exists (
    select 1
      from public.user_blocks b
     where (b.blocker_id = p_user_one and b.blocked_id = p_user_two)
        or (b.blocker_id = p_user_two and b.blocked_id = p_user_one)
  );
end;
$function$;

revoke all on function public.is_vudesk_account_suspended(uuid) from public, anon;
grant execute on function public.is_vudesk_account_suspended(uuid) to authenticated;

revoke all on function public.vudesk_users_blocked(uuid, uuid) from public, anon;
grant execute on function public.vudesk_users_blocked(uuid, uuid) to authenticated;

commit;
