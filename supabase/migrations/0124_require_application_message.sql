-- Require a non-empty application message while allowing concise responses.
-- The browser validates trimmed content; this constraint keeps the database aligned.

begin;

alter table public.job_applications
  drop constraint if exists job_applications_introduction_check;

alter table public.job_applications
  add constraint job_applications_introduction_check
  check (char_length(btrim(introduction)) between 1 and 1000);

comment on column public.job_applications.introduction is
  'Required applicant message, between 1 and 1000 non-whitespace characters.';

commit;
