-- Allow users to read their own profile-media object metadata.
-- Required by Supabase Storage upsert operations when replacing an existing object.
begin;

drop policy if exists "Users can read their own profile media" on storage.objects;
create policy "Users can read their own profile media"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-media'
  and (storage.foldername(name))[1] = auth.uid()::text
);

commit;
