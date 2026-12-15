-- 0056_preserve_shared_history_on_auth_deletion.sql
-- Shared records point to durable profile identities, not short-lived Auth rows.
-- Account-owned private data remains attached to auth.users and can still cascade.
-- Requires 0055_account_deletion_profile_tombstones.sql.

begin;

-- Conversations: keep participant identity and sender attribution through the
-- anonymized profile tombstone. The live participant can still read history.
alter table public.conversations
  drop constraint if exists conversations_participant_one_fkey,
  drop constraint if exists conversations_participant_two_fkey,
  drop constraint if exists conversations_created_by_fkey;

alter table public.conversations
  add constraint conversations_participant_one_profile_fkey
    foreign key (participant_one) references public.profiles(id) on delete set null,
  add constraint conversations_participant_two_profile_fkey
    foreign key (participant_two) references public.profiles(id) on delete set null,
  add constraint conversations_created_by_profile_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

-- Keep columns nullable as a final safety net if a profile tombstone is ever
-- intentionally purged later. Existing participant ordering remains enforced
-- whenever both participants are present.
alter table public.conversations
  alter column participant_one drop not null,
  alter column participant_two drop not null,
  alter column created_by drop not null;

alter table public.conversations
  drop constraint if exists conversations_distinct_participants;
alter table public.conversations
  add constraint conversations_distinct_participants
    check (
      participant_one is null
      or participant_two is null
      or participant_one < participant_two
    );

-- Application links are shared context. Do not erase them when their creator's
-- Auth identity is deleted.
alter table public.conversation_applications
  drop constraint if exists conversation_applications_linked_by_fkey;
alter table public.conversation_applications
  alter column linked_by drop not null;
alter table public.conversation_applications
  add constraint conversation_applications_linked_by_profile_fkey
    foreign key (linked_by) references public.profiles(id) on delete set null;

-- Message sender IDs now resolve to durable profiles. The deletion processor
-- anonymizes the profile; it does not remove message bodies or sender identity.
alter table public.conversation_messages
  drop constraint if exists conversation_messages_sender_id_fkey;
alter table public.conversation_messages
  alter column sender_id drop not null;
alter table public.conversation_messages
  add constraint conversation_messages_sender_profile_fkey
    foreign key (sender_id) references public.profiles(id) on delete set null;

-- Contact requests are shared between two accounts. Keep the request and its
-- application context when either Auth identity is removed.
alter table public.contact_requests
  drop constraint if exists contact_requests_requester_id_fkey,
  drop constraint if exists contact_requests_recipient_id_fkey;
alter table public.contact_requests
  alter column requester_id drop not null,
  alter column recipient_id drop not null;
alter table public.contact_requests
  add constraint contact_requests_requester_profile_fkey
    foreign key (requester_id) references public.profiles(id) on delete set null,
  add constraint contact_requests_recipient_profile_fkey
    foreign key (recipient_id) references public.profiles(id) on delete set null;

alter table public.contact_requests
  drop constraint if exists contact_requests_distinct_users;
alter table public.contact_requests
  add constraint contact_requests_distinct_users
    check (
      requester_id is null
      or recipient_id is null
      or requester_id <> recipient_id
    );

-- Preserve report evidence while allowing the reporter's Auth identity to be
-- deleted. target_user_id intentionally remains Auth-linked and is nulled.
alter table public.reports
  drop constraint if exists reports_reporter_id_fkey;
alter table public.reports
  alter column reporter_id drop not null;
alter table public.reports
  add constraint reports_reporter_profile_fkey
    foreign key (reporter_id) references public.profiles(id) on delete set null;

comment on table public.conversations is
  'Private one-to-one conversations. Participant identities reference durable profiles so Auth deletion does not erase shared history.';
comment on table public.conversation_messages is
  'Private messages visible to surviving conversation participants; sender identity resolves through an anonymized profile tombstone after account deletion.';
comment on table public.contact_requests is
  'Mutual contact history retained across Auth account deletion; private contact methods remain account-owned and are removed separately.';
comment on table public.reports is
  'Private moderation evidence retained when a reporter deletes their Auth account; reporter_id is nulled only if the profile itself is purged.';

commit;
