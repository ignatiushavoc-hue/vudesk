-- Schedule VUDesk expiry processing every five minutes.
-- The expiry worker updates jobs and contact requests, whose write guards
-- normally require an authenticated actor. This private wrapper supplies the
-- service-role claim only inside the trusted database-owned scheduled job.
-- It is not executable by browser roles or service_role clients.

begin;

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.run_vudesk_expirations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform pg_catalog.set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform pg_catalog.set_config('request.jwt.claim.role', 'service_role', true);
  return public.process_vudesk_expirations();
end;
$function$;

revoke all on function public.run_vudesk_expirations()
  from public, anon, authenticated, service_role;
grant execute on function public.run_vudesk_expirations() to postgres;

select cron.schedule(
  'vudesk-expiration-processing',
  '*/5 * * * *',
  'select public.run_vudesk_expirations();'
);

select cron.schedule(
  'vudesk-cron-history-cleanup',
  '0 0 * * *',
  'delete from cron.job_run_details where end_time < now() - interval ''7 days'';'
);

comment on function public.run_vudesk_expirations() is
  'Private pg_cron entry point for scheduled VUDesk expiry processing. Only the postgres role may execute it.';

commit;
