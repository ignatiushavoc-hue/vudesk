-- Private image work samples attached to job applications.
-- Only the applicant and the poster of the related job can view these files.

begin;

create table if not exists public.job_application_media (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.job_applications (id) on delete cascade,
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  file_size bigint not null check (file_size between 1 and 5242880),
  created_at timestamptz not null default now(),
  constraint job_application_media_path_owner check (
    storage_path like applicant_id::text || '/' || application_id::text || '/%'
  )
);

create index if not exists job_application_media_application_idx
  on public.job_application_media (application_id, created_at);

alter table public.job_application_media enable row level security;
revoke all on table public.job_application_media from anon, authenticated;
grant select, insert, delete on table public.job_application_media to authenticated;

drop policy if exists "Applicants and posters can view application images" on public.job_application_media;
create policy "Applicants and posters can view application images"
  on public.job_application_media
  for select
  to authenticated
  using (
    applicant_id = (select auth.uid())
    or exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id = job_application_media.application_id
         and j.poster_id = (select auth.uid())
    )
  );

drop policy if exists "Applicants can attach images to their applications" on public.job_application_media;
create policy "Applicants can attach images to their applications"
  on public.job_application_media
  for insert
  to authenticated
  with check (
    applicant_id = (select auth.uid())
    and exists (
      select 1
        from public.job_applications a
       where a.id = job_application_media.application_id
         and a.applicant_id = (select auth.uid())
    )
  );

drop policy if exists "Applicants can remove their application images" on public.job_application_media;
create policy "Applicants can remove their application images"
  on public.job_application_media
  for delete
  to authenticated
  using (applicant_id = (select auth.uid()));

create or replace function public.guard_job_application_media_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_applicant_id uuid;
  v_count integer;
begin
  select a.applicant_id
    into v_applicant_id
    from public.job_applications a
   where a.id = new.application_id
   for update;

  if not found or v_applicant_id <> new.applicant_id then
    raise exception 'You can only attach images to your own application.';
  end if;

  select count(*)
    into v_count
    from public.job_application_media m
   where m.application_id = new.application_id;

  if v_count >= 5 then
    raise exception 'You can attach up to 5 work images to an application.';
  end if;

  return new;
end;
$function$;

drop trigger if exists guard_job_application_media_count on public.job_application_media;
create trigger guard_job_application_media_count
  before insert on public.job_application_media
  for each row execute function public.guard_job_application_media_count();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'application-media',
  'application-media',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Applicants and posters can view application work images" on storage.objects;
create policy "Applicants and posters can view application work images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'application-media'
    and exists (
      select 1
        from public.job_application_media m
        join public.job_applications a on a.id = m.application_id
        left join public.jobs j on j.id = a.job_id
       where m.storage_path = storage.objects.name
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

drop policy if exists "Applicants can upload work images for their applications" on storage.objects;
create policy "Applicants can upload work images for their applications"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'application-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
        from public.job_applications a
       where a.id::text = (storage.foldername(name))[2]
         and a.applicant_id = (select auth.uid())
    )
  );

drop policy if exists "Applicants can delete their application work images" on storage.objects;
create policy "Applicants can delete their application work images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'application-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1
        from public.job_applications a
       where a.id::text = (storage.foldername(name))[2]
         and a.applicant_id = (select auth.uid())
    )
  );

commit;
