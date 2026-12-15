-- Prevent mutual-contact requests from progressing on moderated applications
-- or applications attached to moderated-hidden jobs.
-- Declines and expirations remain available so pending requests can be cleared.

begin;

create or replace function public.guard_moderated_contact_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status in ('pending', 'accepted') and exists (
    select 1
      from public.job_applications a
      join public.jobs j on j.id = a.job_id
     where a.id = new.application_id
       and (a.moderation_hidden or j.moderation_hidden)
  ) then
    raise exception 'This application is unavailable for new contact requests.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_moderated_contact_request()
  from public, anon, authenticated;

drop trigger if exists contact_requests_guard_moderated_application
  on public.contact_requests;

create trigger contact_requests_guard_moderated_application
  before insert or update of status, application_id
  on public.contact_requests
  for each row
  execute function public.guard_moderated_contact_request();

commit;
