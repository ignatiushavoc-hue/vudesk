-- 0099_exclude_deleted_profiles_from_portfolios.sql
-- Make the deleted-account rule explicit for public portfolio rows and images.
-- Owners retain access to their own rows and images.

begin;

drop policy if exists "Public can view visible portfolio items"
  on public.portfolio_items;

create policy "Public can view visible portfolio items"
  on public.portfolio_items
  for select
  to anon, authenticated
  using (
    is_visible = true
    and exists (
      select 1
        from public.profiles p
       where p.id = portfolio_items.user_id
         and p.profile_visibility = 'public'
         and p.moderation_hidden = false
         and p.account_deleted_at is null
    )
  );

drop policy if exists "Portfolio images are readable by their owner or public viewers"
  on storage.objects;

create policy "Portfolio images are readable by their owner or public viewers"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'portfolio-media'
    and (
      (select auth.uid())::text = (storage.foldername(name))[1]
      or exists (
        select 1
          from public.portfolio_items pi
          join public.profiles p on p.id = pi.user_id
         where pi.image_path = storage.objects.name
           and pi.media_type = 'image'
           and pi.is_visible = true
           and p.profile_visibility = 'public'
           and p.moderation_hidden = false
           and p.account_deleted_at is null
      )
    )
  );

commit;
