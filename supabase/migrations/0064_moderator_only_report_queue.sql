-- Keep internal moderator notes and report metadata out of direct client table reads.
-- Moderators retrieve the queue through a narrowly authorized RPC.

begin;

create or replace function public.get_vudesk_moderation_reports(p_limit integer default 200)
returns setof public.reports
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  return query
    select r.*
      from public.reports r
     order by r.created_at desc
     limit greatest(1, least(coalesce(p_limit, 200), 200));
end;
$function$;

revoke all on function public.get_vudesk_moderation_reports(integer) from public, anon;
grant execute on function public.get_vudesk_moderation_reports(integer) to authenticated;

revoke select on table public.reports from authenticated;

comment on function public.get_vudesk_moderation_reports(integer) is
  'Returns the private report queue only to provisioned moderators. Direct authenticated table reads are disabled so reporters cannot inspect internal moderator notes.';

commit;
