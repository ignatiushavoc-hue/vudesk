-- Fix direct profile messaging without weakening account-status privacy.
-- The public suspension helper intentionally allows users to inspect only their own
-- status. This SECURITY DEFINER RPC checks the recipient's active suspension directly.

begin;

create or replace function public.start_direct_conversation(p_recipient_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sender_id uuid := auth.uid();
  v_conversation_id uuid;
  v_one uuid;
  v_two uuid;
begin
  if v_sender_id is null then
    raise exception 'Sign in to message this creator.';
  end if;

  if p_recipient_id is null or p_recipient_id = v_sender_id then
    raise exception 'You cannot start a conversation with this account.';
  end if;

  -- A caller may check their own suspension status.
  if public.is_vudesk_account_suspended(v_sender_id) then
    raise exception 'Your account cannot send messages while suspended.';
  end if;

  -- Do not call the public helper with another user's ID: it intentionally
  -- rejects cross-account status lookups. This privileged function can check
  -- the active suspension row without exposing that status to the caller.
  if exists (
    select 1
      from public.account_suspensions s
     where s.user_id = p_recipient_id
       and s.lifted_at is null
       and (s.expires_at is null or s.expires_at > now())
  ) then
    raise exception 'This creator is not available for messaging.';
  end if;

  if not exists (
    select 1 from public.profiles p
     where p.id = v_sender_id
       and p.moderation_hidden = false
       and p.account_deleted_at is null
  ) then
    raise exception 'Your account is not available for messaging.';
  end if;

  if not exists (
    select 1 from public.profiles p
     where p.id = p_recipient_id
       and p.profile_visibility = 'public'
       and p.moderation_hidden = false
       and p.account_deleted_at is null
  ) then
    raise exception 'This creator profile is not available for messaging.';
  end if;

  if public.vudesk_users_blocked(v_sender_id, p_recipient_id) then
    raise exception 'Messaging is unavailable between these accounts.';
  end if;

  v_one := least(v_sender_id, p_recipient_id);
  v_two := greatest(v_sender_id, p_recipient_id);

  insert into public.conversations (participant_one, participant_two, created_by)
  values (v_one, v_two, v_sender_id)
  on conflict (participant_one, participant_two) do nothing;

  select c.id into v_conversation_id
    from public.conversations c
   where c.participant_one = v_one
     and c.participant_two = v_two;

  if v_conversation_id is null then
    raise exception 'Could not start this conversation. Please try again.';
  end if;

  return v_conversation_id;
end;
$function$;

revoke all on function public.start_direct_conversation(uuid) from public, anon;
grant execute on function public.start_direct_conversation(uuid) to authenticated;

comment on function public.start_direct_conversation(uuid) is
  'Starts or reuses the unique one-to-one conversation for a signed-in user and an available public creator profile, while preserving account-status privacy.';

commit;
