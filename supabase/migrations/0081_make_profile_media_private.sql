-- Make profile images private and grant signed-URL access only for visible public profiles.
begin;

update storage.buckets
set public = false
where id = 'profile-media';

-- Older rows stored permanent public URLs. Store only the object path going forward.
update public.profiles
set avatar_url = split_part(
  regexp_replace(
    avatar_url,
    '^https?://[^/]+/storage/v1/object/public/profile-media/',
    ''
  ),
  '?',
  1
)
where avatar_url like '%/storage/v1/object/public/profile-media/%';

drop policy if exists "Users can read their own profile media" on storage.objects;
drop policy if exists "Users can read visible profile media" on storage.objects;

create policy "Users can read visible profile media"
on storage.objects for select
to anon, authenticated
using (
  bucket_id = 'profile-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.profiles p
      where p.id::text = (storage.foldername(name))[1]
        and p.profile_visibility = 'public'
        and p.moderation_hidden = false
        and p.account_deleted_at is null
    )
  )
);

commit;
