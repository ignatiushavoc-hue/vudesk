-- Enforce account suspensions against the authenticated actor on workflow writes.
-- Read access, reporting, blocking, and user-initiated deletion remain available.

begin;

create or replace function public.guard_suspended_vudesk_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if v_actor is null then
    raise exception 'Sign in to perform this action.';
  end if;

  if public.is_vudesk_account_suspended(v_actor) then
    raise exception 'This account is currently suspended from VUDesk activity.';
  end if;

  return new;
end;
$function$;

-- Listings and applications can be modified by their owners or counterparties;
-- always check the authenticated actor, not the row's owner column.
drop trigger if exists jobs_block_suspended_users on public.jobs;
create trigger jobs_block_suspended_users
  before insert or update on public.jobs
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists applications_block_suspended_users on public.job_applications;
create trigger applications_block_suspended_users
  before insert or update on public.job_applications
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists contact_requests_block_suspended_users on public.contact_requests;
create trigger contact_requests_block_suspended_users
  before insert or update on public.contact_requests
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists contact_methods_block_suspended_users on public.user_contact_methods;
create trigger contact_methods_block_suspended_users
  before insert or update on public.user_contact_methods
  for each row execute function public.guard_suspended_vudesk_actor();

-- Cover entry points and writes that use SECURITY DEFINER functions too.
drop trigger if exists conversations_block_suspended_actor on public.conversations;
create trigger conversations_block_suspended_actor
  before insert on public.conversations
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists commission_invites_block_suspended_actor on public.commission_invites;
create trigger commission_invites_block_suspended_actor
  before insert or update on public.commission_invites
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists commissions_block_suspended_actor on public.commissions;
create trigger commissions_block_suspended_actor
  before update on public.commissions
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists commission_messages_block_suspended_actor on public.commission_messages;
create trigger commission_messages_block_suspended_actor
  before insert on public.commission_messages
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists conversation_messages_block_suspended_actor on public.conversation_messages;
create trigger conversation_messages_block_suspended_actor
  before insert on public.conversation_messages
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists job_application_media_block_suspended_actor on public.job_application_media;
create trigger job_application_media_block_suspended_actor
  before insert on public.job_application_media
  for each row execute function public.guard_suspended_vudesk_actor();

drop trigger if exists conversation_attachments_block_suspended_actor on public.conversation_message_attachments;
create trigger conversation_attachments_block_suspended_actor
  before insert on public.conversation_message_attachments
  for each row execute function public.guard_suspended_vudesk_actor();

-- Prevent metadata-only attachment inserts from bypassing the block on message sends.
drop policy if exists "Senders can add message attachments" on public.conversation_message_attachments;
create policy "Senders can add message attachments"
  on public.conversation_message_attachments
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1
        from public.conversation_messages m
        join public.conversations c on c.id = m.conversation_id
       where m.id = conversation_message_attachments.message_id
         and m.conversation_id = conversation_message_attachments.conversation_id
         and m.sender_id = (select auth.uid())
         and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
         and not public.vudesk_users_blocked(c.participant_one, c.participant_two)
    )
  );

-- Suspended accounts cannot upload new files, but existing private files remain readable.
drop policy if exists "Applicants can upload work images for their applications" on storage.objects;
create policy "Applicants can upload work images for their applications"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'application-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1 from public.job_applications a
      where a.id::text = (storage.foldername(name))[2]
        and a.applicant_id = (select auth.uid())
    )
  );

drop policy if exists "Conversation participants can upload message images" on storage.objects;
create policy "Conversation participants can upload message images"
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'message-media'
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (c.participant_one = (select auth.uid()) or c.participant_two = (select auth.uid()))
        and not public.vudesk_users_blocked(c.participant_one, c.participant_two)
    )
  );

comment on function public.guard_suspended_vudesk_actor() is
  'Rejects workflow writes by a suspended authenticated actor while preserving read access and safety actions.';

commit;
