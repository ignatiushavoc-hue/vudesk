-- Keep public commission listings out of discovery when their creator
-- has been hidden by moderation or has a deleted account tombstone.
-- Creators retain access to their own listings for review/cleanup.

begin;

drop policy if exists "Anyone can view published commission listings"
  on public.commission_listings;

create policy "Anyone can view published commission listings"
  on public.commission_listings
  for select
  to anon, authenticated
  using (
    status = 'published'
    and exists (
      select 1
        from public.profiles p
       where p.id = commission_listings.creator_id
         and p.moderation_hidden = false
         and p.account_deleted_at is null
    )
  );

comment on policy "Anyone can view published commission listings"
  on public.commission_listings is
  'Public listings are visible only while the creator profile is not moderation-hidden or deleted.';

commit;
