-- 0080_preserve_private_profile_contact_sharing.sql
-- Check moderation/deletion flags without applying public profile visibility
-- rules. Private profiles may still share details through accepted connections.

begin;

create or replace function public.vudesk_contact_accounts_visible(
  p_owner_id uuid,
  p_viewer_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    p_viewer_id = (select auth.uid())
    and exists (
      select 1
        from public.profiles owner_profile
        join public.profiles viewer_profile
          on viewer_profile.id = p_viewer_id
       where owner_profile.id = p_owner_id
         and owner_profile.moderation_hidden = false
         and owner_profile.account_deleted_at is null
         and viewer_profile.moderation_hidden = false
         and viewer_profile.account_deleted_at is null
    );
$function$;

revoke all on function public.vudesk_contact_accounts_visible(uuid, uuid)
  from public, anon;
grant execute on function public.vudesk_contact_accounts_visible(uuid, uuid)
  to authenticated;

drop policy if exists "Connected users can view enabled contact methods"
  on public.user_contact_methods;

create policy "Connected users can view enabled contact methods"
  on public.user_contact_methods
  for select
  to authenticated
  using (
    is_enabled
    and public.vudesk_contact_accounts_visible(
      user_contact_methods.user_id,
      (select auth.uid())
    )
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
