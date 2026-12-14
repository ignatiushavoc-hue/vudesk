-- Renew a listing when it is reopened after its expiry timestamp, even if
-- the five-minute expiry worker has not yet changed paused/closed to expired.
begin;

create or replace function public.prepare_job_listing()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.status = 'open' then
      new.published_at := now();
      new.expires_at := now() + interval '30 days';
    else
      new.published_at := null;
      new.expires_at := null;
    end if;
  else
    -- These fields are system-managed, not client-editable.
    new.id := old.id;
    new.poster_id := old.poster_id;
    new.created_at := old.created_at;

    if new.status = 'open' and old.status <> 'open' then
      if old.status = 'expired'
         or (old.expires_at is not null and old.expires_at <= now()) then
        new.expires_at := now() + interval '30 days';
      elsif old.expires_at is null then
        new.expires_at := now() + interval '30 days';
      else
        new.expires_at := old.expires_at;
      end if;
      new.published_at := coalesce(old.published_at, now());
    else
      new.published_at := old.published_at;
      new.expires_at := old.expires_at;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

comment on function public.prepare_job_listing() is
  'Maintains system-managed publication and expiry timestamps. Reopening any listing whose expiry timestamp has passed renews it for 30 days, even before the scheduled expiry worker runs.';

commit;
