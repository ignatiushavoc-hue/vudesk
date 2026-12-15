-- Remove an obsolete storage policy recreated after message-image uploads were retired.
-- Messaging now supports text and external links only; no client code uses this bucket.

begin;

drop policy if exists "Conversation participants can upload message images"
  on storage.objects;

commit;
