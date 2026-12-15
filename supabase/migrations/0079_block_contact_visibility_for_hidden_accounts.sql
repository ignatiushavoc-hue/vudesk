-- 0079_block_contact_visibility_for_hidden_accounts.sql
-- Mutual connections must not expose contact details for accounts hidden by
-- moderation or marked for deletion. Private profile visibility is unaffected.

begin;

drop policy if exists "Connected users can view enabled contact methods"
  on public.user_contact_methods;

create policy "Connected users can view enabled contact methods"
  on public.user_contact_methods
  for select
  to authenticated
  using (
    is_enabled
    and exists (
      select 1
        from public.contact_requests cr
        join public.job_applications a
          on a.id = cr.application_id
        join public.jobs j
          on j.id = a.job_id
        join public.profiles owner_profile
          on owner_profile.id = user_contact_methods.user_id
        join public.profiles viewer_profile
          on viewer_profile.id = (select auth.uid())
       where cr.status = 'accepted'
         and cr.disconnected_at is null
         and a.moderation_hidden = false
         and j.moderation_hidden = false
         and owner_profile.moderation_hidden = false
         and owner_profile.account_deleted_at is null
         and viewer_profile.moderation_hidden = false
         and viewer_profile.account_deleted_at is null
         and (
           (cr.requester_id = (select auth.uid())
             and cr.recipient_id = user_contact_methods.user_id)
           or
           (cr.recipient_id = (select auth.uid())
             and cr.requester_id = user_contact_methods.user_id)
         )
    )
  );

commit;
