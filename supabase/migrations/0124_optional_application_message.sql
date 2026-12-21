-- Make the application cover letter optional while retaining the 1,000-character ceiling.
-- The application message may be empty; applicants can still attach optional work samples.

begin;

alter table public.job_applications
  drop constraint if exists job_applications_introduction_check;

alter table public.job_applications
  add constraint job_applications_introduction_max_length_check
  check (char_length(btrim(introduction)) <= 1000);

comment on column public.job_applications.introduction is
  'Optional applicant message, up to 1,000 characters.';

commit;
