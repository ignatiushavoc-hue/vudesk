-- Add stable offset pagination to the moderator-only report queue.
begin;

drop function if exists public.get_vudesk_moderation_reports(integer);

create function public.get_vudesk_moderation_reports(
  p_limit integer default 201,
  p_offset integer default 0
)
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
     order by r.created_at desc, r.id desc
     limit greatest(1, least(coalesce(p_limit, 201), 201))
    offset greatest(0, coalesce(p_offset, 0));
end;
$function$;

revoke all on function public.get_vudesk_moderation_reports(integer, integer)
  from public, anon;
grant execute on function public.get_vudesk_moderation_reports(integer, integer)
  to authenticated;

comment on function public.get_vudesk_moderation_reports(integer, integer) is
  'Returns a stable, offset-paginated report queue only to provisioned moderators. Request up to 201 rows to detect whether another 200-row page exists.';

commit;
