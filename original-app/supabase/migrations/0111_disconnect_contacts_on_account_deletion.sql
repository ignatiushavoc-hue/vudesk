-- Preserve contact-request history but end active contact sharing when an
-- account is permanently deleted. This prevents stale pending requests from
-- later generating notifications for a deleted Auth identity.

begin;

create or replace function public.disconnect_contacts_for_deleted_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.account_deleted_at is null and new.account_deleted_at is not null then

    delete from public.portfolio_items
     where user_id = new.id;

    delete from public.job_application_media
     where applicant_id = new.id;
    update public.contact_requests
       set status = 'cancelled',
           responded_at = coalesce(responded_at, now())
     where status = 'pending'
       and (requester_id = new.id or recipient_id = new.id);

    update public.contact_requests
       set disconnected_at = now()
     where status = 'accepted'
       and disconnected_at is null
       and (requester_id = new.id or recipient_id = new.id);

    update public.commission_requests
       set status = case when client_id = new.id then 'withdrawn' else 'declined' end
     where status = 'submitted'
       and (client_id = new.id or creator_id = new.id);

    update public.commissions
       set status = 'cancelled'
     where status not in ('completed', 'declined', 'cancelled', 'expired')
       and (creator_id = new.id or client_profile_id = new.id);

    update public.job_applications a
       set status = case when a.applicant_id = new.id then 'withdrawn' else 'declined' end
     where a.status in ('submitted', 'viewed', 'shortlisted', 'awaiting_response', 'connected')
       and (
         a.applicant_id = new.id
         or exists (
           select 1 from public.jobs j
            where j.id = a.job_id and j.poster_id = new.id
         )
       );
  end if;

  return new;
end;
$function$;

revoke all on function public.disconnect_contacts_for_deleted_profile()
  from public, anon, authenticated;

drop trigger if exists profiles_disconnect_deleted_contacts
  on public.profiles;

create trigger profiles_disconnect_deleted_contacts
  after update of account_deleted_at on public.profiles
  for each row
  execute function public.disconnect_contacts_for_deleted_profile();

-- Reconcile any existing deleted-profile records before the scheduled expiry
-- worker next processes them.
select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);

delete from public.portfolio_items pi
 where exists (
   select 1 from public.profiles p
    where p.id = pi.user_id and p.account_deleted_at is not null
 );

delete from public.job_application_media m
 where exists (
   select 1 from public.profiles p
    where p.id = m.applicant_id and p.account_deleted_at is not null
 );

update public.contact_requests cr
   set status = 'cancelled',
       responded_at = coalesce(cr.responded_at, now())
  where cr.status = 'pending'
    and exists (
      select 1 from public.profiles p
       where p.id in (cr.requester_id, cr.recipient_id)
         and p.account_deleted_at is not null
    );

update public.contact_requests cr
   set disconnected_at = now()
  where cr.status = 'accepted'
    and cr.disconnected_at is null
    and exists (
      select 1 from public.profiles p
       where p.id in (cr.requester_id, cr.recipient_id)
         and p.account_deleted_at is not null
    );

update public.commission_requests cr
   set status = case
     when exists (
       select 1 from public.profiles p
        where p.id = cr.client_id and p.account_deleted_at is not null
     ) then 'withdrawn'
     else 'declined'
   end
 where cr.status = 'submitted'
   and exists (
     select 1 from public.profiles p
      where p.id in (cr.client_id, cr.creator_id)
        and p.account_deleted_at is not null
   );

update public.commissions c
   set status = 'cancelled'
 where c.status not in ('completed', 'declined', 'cancelled', 'expired')
   and exists (
     select 1 from public.profiles p
      where p.id in (c.creator_id, c.client_profile_id)
        and p.account_deleted_at is not null
   );

update public.job_applications a
   set status = 'withdrawn'
 where a.status in ('submitted', 'viewed', 'shortlisted', 'awaiting_response', 'connected')
   and exists (
     select 1 from public.profiles p
      where p.id = a.applicant_id and p.account_deleted_at is not null
   );

comment on function public.disconnect_contacts_for_deleted_profile() is
  'Removes private portfolio and application-media metadata, closes active applications and commissions, cancels pending requests, and disconnects accepted contact sharing when a profile is tombstoned by account deletion. Shared historical records remain.';

commit;
