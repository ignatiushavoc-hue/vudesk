-- Bind every submitted request to the actual owner of its selected listing.
-- The original policy used an ambiguous unqualified creator_id inside a subquery.

begin;

drop policy if exists "Clients can submit commission requests" on public.commission_requests;
create policy "Clients can submit commission requests"
  on public.commission_requests for insert to authenticated
  with check (
    commission_requests.client_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1
      from public.commission_listings l
      where l.id = commission_requests.listing_id
        and l.creator_id = commission_requests.creator_id
        and l.status = 'published'
        and l.creator_id <> (select auth.uid())
        and not public.vudesk_users_blocked((select auth.uid()), l.creator_id)
    )
  );

-- Repeat the relationship check in the trusted trigger so future policy edits
-- cannot accidentally permit a forged creator_id.
create or replace function public.guard_commission_marketplace_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_listing_creator uuid;
  v_listing_status text;
begin
  if auth.uid() is null or new.client_id <> auth.uid() then
    raise exception 'Sign in with the account submitting this request.';
  end if;

  if public.is_vudesk_account_suspended(auth.uid()) then
    raise exception 'This account is currently suspended from VUDesk activity.';
  end if;

  select creator_id, status
    into v_listing_creator, v_listing_status
    from public.commission_listings
   where id = new.listing_id;

  if not found
     or v_listing_creator is distinct from new.creator_id
     or v_listing_status <> 'published'
     or v_listing_creator = auth.uid() then
    raise exception 'This commission listing is no longer available.';
  end if;

  if exists (
    select 1 from public.account_suspensions s
    where s.user_id = v_listing_creator
      and s.lifted_at is null
      and (s.expires_at is null or s.expires_at > now())
  ) then
    raise exception 'This creator is currently unable to receive commission requests.';
  end if;

  if public.vudesk_users_blocked(auth.uid(), v_listing_creator) then
    raise exception 'You cannot request a commission from this account.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_commission_marketplace_request() from public, anon, authenticated;

commit;
