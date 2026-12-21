-- Require a non-empty application message while allowing concise responses.
-- The browser validates trimmed content; this constraint rejects whitespace-only values
-- including tabs and line breaks at the database boundary.

begin;

alter table public.job_applications
  drop constraint if exists job_applications_introduction_check;

alter table public.job_applications
  add constraint job_applications_introduction_check
  check (
    char_length(introduction) between 1 and 1000
    and introduction ~ '[^[:space:]]'
  );

comment on column public.job_applications.introduction is
  'Required applicant message, between 1 and 1000 characters and containing non-whitespace text.';

commit;
