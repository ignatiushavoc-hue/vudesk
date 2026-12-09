-- Extend suspension enforcement to portfolio publishing and saved-job creation.
-- Existing content remains readable and users may still remove their own content.

begin;

drop trigger if exists portfolio_items_block_suspended_actor on public.portfolio_items;
create trigger portfolio_items_block_suspended_actor
  before insert or update on public.portfolio_items
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists saved_jobs_block_suspended_actor on public.saved_jobs;
create trigger saved_jobs_block_suspended_actor
  before insert on public.saved_jobs
  for each row execute function public.guard_suspended_vudesk_actor();

-- Storage upserts can use UPDATE rather than INSERT, so guard both paths.
drop policy if exists "Users can upload their own portfolio images" on storage.objects;
create policy "Users can upload their own portfolio images"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
  );

drop policy if exists "Users can update their own portfolio images" on storage.objects;
create policy "Users can update their own portfolio images"
  on storage.objects
  for update to authenticated
  using (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
  )
  with check (
    bucket_id = 'portfolio-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
  );

comment on trigger portfolio_items_block_suspended_actor on public.portfolio_items is
  'Suspended accounts cannot publish or edit portfolio entries; deletion remains available.';
comment on trigger saved_jobs_block_suspended_actor on public.saved_jobs is
  'Suspended accounts cannot create new saved-job entries; removal remains available.';

commit;
