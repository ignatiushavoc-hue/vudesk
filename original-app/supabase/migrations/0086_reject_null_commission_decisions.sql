-- Reject a NULL commission decision explicitly.
-- SQL's three-valued logic makes "NULL NOT IN (...)" evaluate to NULL,
-- which would otherwise fall through to the acceptance branch.

begin;

create or replace function public.respond_to_commission_request(
  p_request_id uuid,
  p_decision text,
  p_response_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_request public.commission_requests%rowtype;
  v_listing public.commission_listings%rowtype;
  v_client_name text;
  v_client_username text;
  v_commission_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to respond to this request.';
  end if;

  if p_decision is null or p_decision not in ('accepted','declined') then
    raise exception 'Choose whether to accept or decline this request.';
  end if;

  if p_response_note is not null and char_length(btrim(p_response_note)) > 2000 then
    raise exception 'Your response must be 2,000 characters or fewer.';
  end if;

  select * into v_request
  from public.commission_requests
  where id = p_request_id
  for update;

  if not found or v_request.creator_id <> auth.uid() then
    raise exception 'Request not found or you do not have permission to respond.';
  end if;

  if v_request.status <> 'submitted' then
    raise exception 'This request has already been answered or withdrawn.';
  end if;

  if public.is_vudesk_account_suspended(auth.uid())
     or exists (
       select 1 from public.account_suspensions s
       where s.user_id = v_request.client_id
         and s.lifted_at is null
         and (s.expires_at is null or s.expires_at > now())
     ) then
    raise exception 'A suspended account cannot continue this request.';
  end if;

  if public.vudesk_users_blocked(v_request.client_id, v_request.creator_id) then
    raise exception 'This request cannot continue while either account has blocked the other.';
  end if;

  if p_decision = 'declined' then
    update public.commission_requests
       set status = 'declined',
           response_note = nullif(btrim(p_response_note), '')
     where id = p_request_id;
    return null;
  end if;

  select * into v_listing
  from public.commission_listings
  where id = v_request.listing_id
  for key share;

  if not found or v_listing.creator_id <> v_request.creator_id then
    raise exception 'This commission listing is no longer available.';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_request.client_id
      and p.moderation_hidden = false
      and p.account_deleted_at is null
  ) then
    raise exception 'This client account is no longer available.';
  end if;

  select
    coalesce(nullif(btrim(display_name), ''), nullif(btrim(imvu_username), ''), 'VUDesk member'),
    nullif(btrim(imvu_username), '')
    into v_client_name, v_client_username
  from public.profiles
  where id = v_request.client_id;

  insert into public.commissions (
    creator_id, client_profile_id, title, description,
    client_name, client_imvu_username, status, source, amount, currency
  ) values (
    v_request.creator_id, v_request.client_id, v_listing.title, v_request.message,
    v_client_name, v_client_username, 'discussion', 'public_form',
    v_request.budget, v_request.currency
  )
  returning id into v_commission_id;

  update public.commission_requests
     set status = 'accepted',
         response_note = nullif(btrim(p_response_note), ''),
         linked_commission_id = v_commission_id
   where id = p_request_id;

  return v_commission_id;
end;
$function$;

revoke all on function public.respond_to_commission_request(uuid, text, text)
  from public, anon;
grant execute on function public.respond_to_commission_request(uuid, text, text)
  to authenticated;

commit;
