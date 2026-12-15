-- 0057_preserve_profile_moderation_and_deletion_visibility.sql
-- Reapply the moderation-aware public profile policy after migration 0055
-- added the account-deletion tombstone condition.

begin;

drop policy if exists "Public profiles and account owners can view profiles"
  on public.profiles;

create policy "Public profiles and account owners can view profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (
    account_deleted_at is null
    and (
      id = (select auth.uid())
      or (
        profile_visibility = 'public'
        and moderation_hidden = false
      )
    )
  );

commit;
