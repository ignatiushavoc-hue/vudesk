-- Retire obsolete message-media access policies.
-- Messaging is text + links only. The bucket is empty, but Supabase protects
-- storage.buckets from direct SQL deletion. Remove the bucket through the
-- Supabase Dashboard or Storage API instead of modifying storage tables here.

drop policy if exists "Conversation participants can view message images" on storage.objects;
drop policy if exists "Senders can delete their message images" on storage.objects;
drop policy if exists "Conversation participants can upload message images" on storage.objects;
