-- Restrict application reports to the applicant and the job poster.
-- The report preparation trigger validates that an application exists, but existence
-- alone must not let unrelated users submit reports against private applications.

begin;

create or replace function public.guard_vudesk_application_report_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.target_type = 'application'
     and not exists (
       select 1
         from public.job_applications a
         join public.jobs j on j.id = a.job_id
        where a.id = new.target_id
          and new.reporter_id in (a.applicant_id, j.poster_id)
     ) then
    raise exception 'You can only report an application you are involved in.';
  end if;

  return new;
end;
$function$;

drop trigger if exists reports_validate_application_participant
  on public.reports;

create trigger reports_validate_application_participant
  after insert on public.reports
  for each row
  execute function public.guard_vudesk_application_report_access();

revoke all on function public.guard_vudesk_application_report_access()
  from public, anon, authenticated;

comment on function public.guard_vudesk_application_report_access() is
  'Prevents reports from being filed against private applications by users who are neither the applicant nor the job poster.';

commit;
