-- Stop active application progression when its job or application is hidden.
-- Participants can still decline or withdraw to close out an existing application.

begin;

create or replace function public.guard_moderated_application_progression()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status
     and new.status in ('viewed', 'shortlisted', 'awaiting_response', 'connected')
     and exists (
       select 1
         from public.jobs j
        where j.id = old.job_id
          and j.moderation_hidden = true
     ) then
    raise exception 'This application cannot progress because its job is unavailable.';
  end if;

  if new.status is distinct from old.status
     and new.status in ('viewed', 'shortlisted', 'awaiting_response', 'connected')
     and old.moderation_hidden then
    raise exception 'This application is unavailable.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_moderated_application_progression()
  from public, anon, authenticated;

drop trigger if exists job_applications_guard_moderated_progression
  on public.job_applications;

create trigger job_applications_guard_moderated_progression
  before update of status
  on public.job_applications
  for each row
  execute function public.guard_moderated_application_progression();

commit;
