-- Trigger functions are invoked by PostgreSQL's trigger engine, not by client RPCs.
-- Remove default/client EXECUTE grants without changing trigger behavior.

begin;

revoke all on function public.guard_private_user_data_dob() from public, anon, authenticated;
revoke all on function public.prepare_job_listing() from public, anon, authenticated;
revoke all on function public.guard_job_application() from public, anon, authenticated;
revoke all on function public.record_job_application_status_event() from public, anon, authenticated;

revoke all on function public.notify_job_application_event() from public, anon, authenticated;
revoke all on function public.notify_contact_request_event() from public, anon, authenticated;
revoke all on function public.notify_job_lifecycle_event() from public, anon, authenticated;

revoke all on function public.guard_job_listing_status() from public, anon, authenticated;
revoke all on function public.prepare_vudesk_report() from public, anon, authenticated;
revoke all on function public.set_report_updated_at() from public, anon, authenticated;
revoke all on function public.guard_suspended_vudesk_actor() from public, anon, authenticated;

commit;
