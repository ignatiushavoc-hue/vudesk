-- Hide application media whenever either the application or its parent job
-- is hidden. Apply the same rule to metadata and private Storage objects.

begin;

drop policy if exists "Applicants and posters can view application images"
  on public.job_application_media;
create policy "Applicants and posters can view application images"
  on public.job_application_media
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id = job_application_media.application_id
         and a.moderation_hidden = false
         and j.moderation_hidden = false
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

drop policy if exists "Applicants and posters can view application work images"
  on storage.objects;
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
        join public.jobs j on j.id = a.job_id
       where m.storage_path = storage.objects.name
         and a.moderation_hidden = false
         and j.moderation_hidden = false
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

drop policy if exists "Applicants can upload work images for their applications"
  on storage.objects;
create policy "Applicants can upload work images for their applications"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'application-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id::text = (storage.foldername(name))[2]
         and a.applicant_id = (select auth.uid())
         and a.moderation_hidden = false
         and j.moderation_hidden = false
    )
  );

drop policy if exists "Applicants can attach images to their applications"
  on public.job_application_media;
create policy "Applicants can attach images to their applications"
  on public.job_application_media
  for insert
  to authenticated
  with check (
    applicant_id = (select auth.uid())
    and exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id = job_application_media.application_id
         and a.applicant_id = (select auth.uid())
         and a.moderation_hidden = false
         and j.moderation_hidden = false
    )
  );

commit;
