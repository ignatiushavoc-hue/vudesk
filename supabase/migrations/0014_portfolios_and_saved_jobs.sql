-- VUDesk creator portfolios and private saved jobs.
-- Portfolio media is stored in a private bucket and exposed only when its
-- portfolio item and profile are public. Saved jobs are owner-only.
-- Requires migrations 0001-0013.

begin;

create table if not exists public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  category text not null check (category in (
    'clothing_fashion',
    'accessories',
    'rooms_furniture',
    'textures_materials',
    'avatars_appearance',
    'graphics_branding',
    'animation_poses',
    'technical_other'
  )),
  media_type text not null check (media_type in ('image', 'link')),
  image_path text,
  external_url text,
  is_visible boolean not null default true,
  sort_order integer not null default 0 check (sort_order between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portfolio_items_media_shape check (
    (media_type = 'image' and image_path is not null and external_url is null)
    or
    (media_type = 'link' and external_url is not null and image_path is null)
  ),
  constraint portfolio_items_image_path_owner check (
    image_path is null or image_path like user_id::text || '/%'
  ),
  constraint portfolio_items_external_url_valid check (
    external_url is null or (
      char_length(external_url) <= 2048
      and external_url ~* '^https?://'
    )
  )
);

create index if not exists portfolio_items_public_order_idx
  on public.portfolio_items (user_id, is_visible, sort_order, created_at desc);

alter table public.portfolio_items enable row level security;
grant select on public.portfolio_items to anon, authenticated;
grant insert, update, delete on public.portfolio_items to authenticated;

drop policy if exists "Public can view visible portfolio items" on public.portfolio_items;
create policy "Public can view visible portfolio items"
  on public.portfolio_items
  for select
  to anon, authenticated
  using (
    is_visible = true
    and exists (
      select 1 from public.profiles p
       where p.id = portfolio_items.user_id
         and p.profile_visibility = 'public'
         and p.moderation_hidden = false
    )
  );

drop policy if exists "Owners can view all their portfolio items" on public.portfolio_items;
create policy "Owners can view all their portfolio items"
  on public.portfolio_items
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can create their own portfolio items" on public.portfolio_items;
create policy "Users can create their own portfolio items"
  on public.portfolio_items
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own portfolio items" on public.portfolio_items;
create policy "Users can update their own portfolio items"
  on public.portfolio_items
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can delete their own portfolio items" on public.portfolio_items;
create policy "Users can delete their own portfolio items"
  on public.portfolio_items
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

drop trigger if exists portfolio_items_set_updated_at on public.portfolio_items;
create trigger portfolio_items_set_updated_at
  before update on public.portfolio_items
  for each row execute function public.set_updated_at();

-- Private bucket: storage reads are allowed only to the owner or when the
-- matching portfolio item is intentionally public on a public, non-hidden profile.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-media',
  'portfolio-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Portfolio images are readable by their owner or public viewers" on storage.objects;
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
      )
    )
  );

drop policy if exists "Users can upload their own portfolio images" on storage.objects;
create policy "Users can upload their own portfolio images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can update their own portfolio images" on storage.objects;
create policy "Users can update their own portfolio images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own portfolio images" on storage.objects;
create policy "Users can delete their own portfolio images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create table if not exists public.saved_jobs (
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, job_id)
);

create index if not exists saved_jobs_user_saved_idx
  on public.saved_jobs (user_id, saved_at desc);

alter table public.saved_jobs enable row level security;
revoke all on table public.saved_jobs from anon;
grant select, insert, delete on public.saved_jobs to authenticated;

drop policy if exists "Users can view their own saved jobs" on public.saved_jobs;
create policy "Users can view their own saved jobs"
  on public.saved_jobs
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can save their own jobs" on public.saved_jobs;
create policy "Users can save their own jobs"
  on public.saved_jobs
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.jobs j
       where j.id = saved_jobs.job_id
         and j.status in ('open', 'paused')
         and j.moderation_hidden = false
    )
  );

drop policy if exists "Users can remove their own saved jobs" on public.saved_jobs;
create policy "Users can remove their own saved jobs"
  on public.saved_jobs
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

commit;
