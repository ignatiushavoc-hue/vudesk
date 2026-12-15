-- 0078_revoke_contact_visibility_for_moderated_work.sql
-- Existing accepted connections must not keep exposing contact details after
-- the underlying application or job is hidden by moderation.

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
       where cr.status = 'accepted'
         and cr.disconnected_at is null
         and a.moderation_hidden = false
         and j.moderation_hidden = false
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
