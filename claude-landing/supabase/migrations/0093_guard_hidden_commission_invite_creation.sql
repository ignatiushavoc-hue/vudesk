-- Do not issue new commission invitations from hidden or deleted creator accounts.

begin;

create or replace function public.create_commission_invite(p_commission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_token uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  if not exists (
    select 1
    from public.commissions c
    join public.profiles p on p.id = c.creator_id
    where c.id = p_commission_id
      and c.creator_id = auth.uid()
      and c.client_profile_id is null
      and p.moderation_hidden = false
      and p.account_deleted_at is null
  ) then
    raise exception 'Commission not found or invitations are unavailable for this account.';
  end if;

  insert into public.commission_invites (commission_id, created_by)
  values (p_commission_id, auth.uid())
  returning token into v_token;

  return v_token;
end;
$function$;

revoke all on function public.create_commission_invite(uuid) from public, anon;
grant execute on function public.create_commission_invite(uuid) to authenticated;

commit;
