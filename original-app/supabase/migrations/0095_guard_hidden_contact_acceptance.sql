-- Do not allow a pending contact request to become an accepted connection
-- after either participant has been hidden or deleted.
-- Declines and expirations remain available to clear existing requests.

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

  if new.status = 'accepted' and not exists (
    select 1
      from public.profiles requester
      join public.profiles recipient
        on recipient.id = new.recipient_id
     where requester.id = new.requester_id
       and requester.moderation_hidden = false
       and requester.account_deleted_at is null
       and recipient.moderation_hidden = false
       and recipient.account_deleted_at is null
  ) then
    raise exception 'This contact request cannot be accepted because an account is unavailable.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_moderated_contact_request()
  from public, anon, authenticated;

commit;
