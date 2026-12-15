-- Prevent commission invites from linking hidden or deleted accounts.
-- Existing accepted invitations remain idempotently readable; new acceptance is guarded.

begin;

create or replace function public.accept_commission_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_invite public.commission_invites%rowtype;
  v_creator_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must sign in before accepting an invitation.';
  end if;

  select * into v_invite
  from public.commission_invites
  where token = p_token
  for update;

  if not found then
    raise exception 'This invitation is invalid.';
  end if;

  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = auth.uid() then
      return v_invite.commission_id;
    end if;
    raise exception 'This invitation has already been used.';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'This invitation has expired.';
  end if;

  select c.creator_id into v_creator_id
  from public.commissions c
  where c.id = v_invite.commission_id
  for update;

  if v_creator_id is null or v_creator_id = auth.uid() then
    raise exception 'This invitation cannot be accepted by this account.';
  end if;

  if not exists (
    select 1
    from public.profiles creator_profile
    join public.profiles client_profile on client_profile.id = auth.uid()
    where creator_profile.id = v_creator_id
      and creator_profile.moderation_hidden = false
      and creator_profile.account_deleted_at is null
      and client_profile.moderation_hidden = false
      and client_profile.account_deleted_at is null
  ) then
    raise exception 'This invitation is no longer available.';
  end if;

  if public.vudesk_users_blocked(v_creator_id, auth.uid()) then
    raise exception 'This invitation cannot be accepted while either account has blocked the other.';
  end if;

  update public.commissions
  set client_profile_id = auth.uid()
  where id = v_invite.commission_id
    and client_profile_id is null;

  if not found then
    raise exception 'A client account is already linked to this commission.';
  end if;

  update public.commission_invites
  set accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.commission_id;
end;
$function$;

revoke all on function public.accept_commission_invite(uuid) from public, anon;
grant execute on function public.accept_commission_invite(uuid) to authenticated;

commit;
