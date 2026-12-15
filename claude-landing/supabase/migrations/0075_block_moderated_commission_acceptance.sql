-- Prevent accepting an existing commission request when its creator has
-- since been hidden by moderation or had their account deleted.
-- Declining remains available so pending requests can still be closed.

begin;

create or replace function public.guard_moderated_commission_request_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status = 'accepted'
     and not exists (
       select 1
       from public.commission_listings l
       join public.profiles p on p.id = l.creator_id
       where l.id = new.listing_id
         and l.creator_id = new.creator_id
         and p.moderation_hidden = false
         and p.account_deleted_at is null
     ) then
    raise exception 'This commission request can no longer be accepted.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_moderated_commission_request_acceptance()
  from public, anon, authenticated;

drop trigger if exists commission_requests_guard_moderated_acceptance
  on public.commission_requests;

create trigger commission_requests_guard_moderated_acceptance
  before update of status, listing_id, creator_id
  on public.commission_requests
  for each row
  execute function public.guard_moderated_commission_request_acceptance();

commit;
