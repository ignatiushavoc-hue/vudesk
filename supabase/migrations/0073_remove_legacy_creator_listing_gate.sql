-- Commission listings are available to every registered, non-suspended member.
-- The legacy profiles.is_creator flag is not a valid authorization source.

begin;

drop policy if exists "Creators can create their own commission listings"
  on public.commission_listings;

create policy "Members can create their own commission listings"
  on public.commission_listings
  for insert
  to authenticated
  with check (
    creator_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
  );

comment on policy "Members can create their own commission listings"
  on public.commission_listings is
  'Any authenticated, non-suspended member may publish their own service listing; legacy is_creator is not used for authorization.';

commit;
