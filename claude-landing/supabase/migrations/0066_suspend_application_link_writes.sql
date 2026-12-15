-- Suspended users cannot add or edit work links on existing applications.
-- Deleting links remains available so users can clean up their own content.
begin;

drop trigger if exists job_application_links_block_suspended_actor
  on public.job_application_links;

create trigger job_application_links_block_suspended_actor
  before insert or update on public.job_application_links
  for each row
  execute function public.guard_suspended_vudesk_actor();

comment on trigger job_application_links_block_suspended_actor
  on public.job_application_links is
  'Suspended accounts cannot add or edit application work links; deletion remains available.';

commit;
