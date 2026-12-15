-- Suspended accounts may keep and remove existing profile images, but cannot upload or replace them.
begin;

drop policy if exists "Users can upload their own profile media" on storage.objects;
create policy "Users can upload their own profile media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_vudesk_account_suspended((select auth.uid()))
);

drop policy if exists "Users can update their own profile media" on storage.objects;
create policy "Users can update their own profile media"
on storage.objects for update to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_vudesk_account_suspended((select auth.uid()))
)
with check (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_vudesk_account_suspended((select auth.uid()))
);

commit;
