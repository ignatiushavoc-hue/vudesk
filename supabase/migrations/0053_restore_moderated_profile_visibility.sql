-- Restore the moderation-hidden check on public profile reads.
-- Migration 0005 replaced the original moderation-aware policy without carrying
-- forward the moderation_hidden predicate, allowing hidden profiles to reappear
-- in public profile queries. Owners retain access to their own profile.

begin;

drop policy if exists "Public profiles and account owners can view profiles"
  on public.profiles;

create policy "Public profiles and account owners can view profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (
    id = (select auth.uid())
    or (
      profile_visibility = 'public'
      and moderation_hidden = false
    )
  );

commit;
