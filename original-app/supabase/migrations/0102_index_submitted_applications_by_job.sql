-- Speed up the unread-application count used by the navigation badge.
-- This index contains only submitted applications, which keeps it smaller
-- than a general-purpose status index.

begin;

create index if not exists job_applications_submitted_by_job_idx
  on public.job_applications (job_id)
  where status = 'submitted';

commit;
