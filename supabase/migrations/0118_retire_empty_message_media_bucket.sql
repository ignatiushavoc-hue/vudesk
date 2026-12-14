-- Retire the empty message-media bucket after message image uploads were removed.
-- Messaging is text + links only; no current frontend or account-deletion code uses this bucket.

drop policy if exists "Conversation participants can view message images" on storage.objects;
drop policy if exists "Senders can delete their message images" on storage.objects;
drop policy if exists "Conversation participants can upload message images" on storage.objects;

do $$
begin
  if exists (
    select 1
    from storage.objects
    where bucket_id = 'message-media'
  ) then
    raise exception 'Cannot remove message-media: the bucket contains objects. Review and migrate or delete them first.';
  end if;

  delete from storage.buckets
  where id = 'message-media';
end;
$$;
