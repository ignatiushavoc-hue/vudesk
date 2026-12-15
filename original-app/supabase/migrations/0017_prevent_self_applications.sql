-- Prevent a job poster from applying to their own listing.
-- This database-level check also blocks direct API requests that bypass the UI.

create or replace function public.prevent_job_poster_self_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.jobs
    where id = new.job_id
      and poster_id = new.applicant_id
  ) then
    raise exception 'You cannot apply to your own job listing.'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_job_poster_self_application
  on public.job_applications;

create trigger prevent_job_poster_self_application
before insert or update of job_id, applicant_id
on public.job_applications
for each row
execute function public.prevent_job_poster_self_application();
