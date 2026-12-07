-- Add structured skills to job listings so they are separate from free-form requirements.
begin;
alter table public.jobs
  add column if not exists skills text[] not null default '{}'::text[];
alter table public.jobs
  add constraint jobs_skills_limit check (cardinality(skills) <= 20);
comment on column public.jobs.skills is
  'Optional structured skills requested for this job; kept separate from free-form additional requirements.';
commit;
