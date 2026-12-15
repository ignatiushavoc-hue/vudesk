-- Migration 0071 tightened application image visibility and upload eligibility.
-- Preserve the suspension check previously added by 0031, which must remain
-- enforced at the Storage layer as well as by the metadata insert trigger.

begin;

drop policy if exists "Applicants can upload work images for their applications"
  on storage.objects;

create policy "Applicants can upload work images for their applications"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'application-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1
        from public.job_applications a
       where a.id::text = (storage.foldername(name))[2]
         and a.applicant_id = (select auth.uid())
         and a.moderation_hidden = false
    )
  );

commit;
