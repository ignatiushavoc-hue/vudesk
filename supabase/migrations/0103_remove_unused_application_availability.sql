-- Remove the unused application availability field.
-- The application flow collects an introduction only; no UI or query reads this field.

begin;

alter table public.job_applications
  drop column if exists availability_date;

commit;
