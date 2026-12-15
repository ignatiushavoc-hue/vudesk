-- Keep application child records out of participant queries when a
-- moderator has hidden the parent application.
-- The parent application policy already excludes moderated-hidden rows.

begin;

drop policy if exists "Applicants and posters can view application links"
  on public.job_application_links;

create policy "Applicants and posters can view application links"
  on public.job_application_links
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id = job_application_links.application_id
         and a.moderation_hidden = false
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

drop policy if exists "Applicants and posters can view application status history"
  on public.job_application_status_events;

create policy "Applicants and posters can view application status history"
  on public.job_application_status_events
  for select
  to authenticated
  using (
    exists (
      select 1
        from public.job_applications a
        join public.jobs j on j.id = a.job_id
       where a.id = job_application_status_events.application_id
         and a.moderation_hidden = false
         and (
           a.applicant_id = (select auth.uid())
           or j.poster_id = (select auth.uid())
         )
    )
  );

commit;
