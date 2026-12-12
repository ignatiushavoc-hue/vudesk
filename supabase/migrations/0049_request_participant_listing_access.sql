-- Let people involved in a commission request retain access to its listing context,
-- even after the creator pauses or archives that listing.
begin;

drop policy if exists "Request participants can view referenced commission listings" on public.commission_listings;
create policy "Request participants can view referenced commission listings"
  on public.commission_listings for select to authenticated
  using (
    exists (
      select 1
      from public.commission_requests r
      where r.listing_id = commission_listings.id
        and (r.creator_id = (select auth.uid()) or r.client_id = (select auth.uid()))
    )
  );

commit;
