-- Retire features removed from the VUDesk product.
-- Job listings are one-off by default; the job type field is no longer used.
-- Saved jobs were removed from the interface and have no remaining application references.

begin;

drop table if exists public.saved_jobs;

alter table public.jobs
  drop column if exists job_type;

commit;
