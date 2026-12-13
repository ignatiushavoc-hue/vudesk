-- Close pending contact requests when their application is declined or withdrawn.
-- Also persist lazy expiry when a recipient responds after the deadline.
-- Raising after an UPDATE rolls that UPDATE back, so the expired branch returns
-- normally and lets the caller refresh the now-expired request.

begin;

create or replace function public.respond_to_contact_request(
  p_request_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_application_id uuid;
  v_recipient_id uuid;
  v_status text;
  v_expires_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Sign in to respond to a contact request.';
  end if;

  if p_accept is null then
    raise exception 'Choose whether to accept or decline the contact request.';
  end if;

  select cr.application_id, cr.recipient_id, cr.status, cr.expires_at
    into v_application_id, v_recipient_id, v_status, v_expires_at
    from public.contact_requests cr
   where cr.id = p_request_id
   for update;

  if not found then
    raise exception 'Contact request not found.';
  end if;

  if auth.uid() <> v_recipient_id then
    raise exception 'Only the recipient can respond to this request.';
  end if;

  if v_status <> 'pending' then
    raise exception 'This contact request is no longer pending.';
  end if;

  if v_expires_at <= now() then
    update public.contact_requests
       set status = 'expired',
           responded_at = now()
     where id = p_request_id;
    return;
  end if;

  update public.contact_requests
     set status = case when p_accept then 'accepted' else 'declined' end,
         responded_at = now()
   where id = p_request_id;

  if p_accept then
    update public.job_applications
       set status = 'connected'
     where id = v_application_id;
  end if;
end;
$function$;

revoke all on function public.respond_to_contact_request(uuid, boolean)
  from public, anon;
grant execute on function public.respond_to_contact_request(uuid, boolean)
  to authenticated;

create or replace function public.cancel_pending_contact_for_closed_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status
     and new.status in ('declined', 'withdrawn') then
    update public.contact_requests
       set status = 'cancelled',
           responded_at = now()
     where application_id = new.id
       and status = 'pending';
  end if;

  return new;
end;
$function$;

revoke all on function public.cancel_pending_contact_for_closed_application()
  from public, anon, authenticated;

drop trigger if exists job_applications_cancel_pending_contact
  on public.job_applications;

create trigger job_applications_cancel_pending_contact
  after update of status on public.job_applications
  for each row
  execute function public.cancel_pending_contact_for_closed_application();

-- Clean up any stale requests created before this guard was installed.
select pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);

update public.contact_requests cr
   set status = 'cancelled',
       responded_at = coalesce(cr.responded_at, now())
  from public.job_applications a
 where a.id = cr.application_id
   and a.status in ('declined', 'withdrawn')
   and cr.status = 'pending';

comment on function public.cancel_pending_contact_for_closed_application() is
  'Cancels an outstanding contact request when its application is declined or withdrawn, preventing a stale request from being accepted later.';

commit;
