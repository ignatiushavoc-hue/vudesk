-- Keep account deletion from being blocked by historical requests tied to a listing.
-- Removing a listing also removes its request records; commissions already created
-- from accepted requests remain independent and retain their own history.

begin;

alter table public.commission_requests
  drop constraint if exists commission_requests_listing_id_fkey;

alter table public.commission_requests
  add constraint commission_requests_listing_id_fkey
  foreign key (listing_id)
  references public.commission_listings(id)
  on delete cascade;

commit;
