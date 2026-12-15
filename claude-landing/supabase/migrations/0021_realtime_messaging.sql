-- Enable Supabase Realtime delivery for new conversation messages.
-- Safe to run even if the publication/table membership already exists.

begin;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversation_messages'
  ) then
    execute 'alter publication supabase_realtime add table public.conversation_messages';
  end if;
end;
$$;

commit;
