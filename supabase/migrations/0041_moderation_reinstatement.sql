-- Give moderators a safe active-suspension view and an audited early-reinstatement action.
begin;

create or replace function public.get_vudesk_active_suspensions()
returns table (
  id uuid,
  user_id uuid,
  display_name text,
  imvu_username text,
  reason text,
  expires_at timestamptz,
  created_at timestamptz
)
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
  select s.id, s.user_id, p.display_name, p.imvu_username,
         s.reason, s.expires_at, s.created_at
    from public.account_suspensions s
    left join public.profiles p on p.id = s.user_id
   where s.lifted_at is null
     and (s.expires_at is null or s.expires_at > now())
   order by s.created_at desc;
end;
$function$;

create or replace function public.reinstate_vudesk_user(
  p_suspension_id uuid,
  p_moderator_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_suspension public.account_suspensions%rowtype;
begin
  if v_actor is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  if p_moderator_notes is not null and char_length(p_moderator_notes) > 2000 then
    raise exception 'Moderator notes are too long.';
  end if;

  select * into v_suspension
    from public.account_suspensions
   where id = p_suspension_id
   for update;

  if not found then
    raise exception 'Suspension not found.';
  end if;

  if v_suspension.lifted_at is not null
     or (v_suspension.expires_at is not null and v_suspension.expires_at <= now()) then
    raise exception 'This suspension is no longer active.';
  end if;

  update public.account_suspensions
     set lifted_at = now(),
         lifted_by = v_actor
   where id = v_suspension.id;

  insert into public.moderation_actions
    (moderator_id, report_id, target_type, target_id, action, notes)
  values
    (v_actor, v_suspension.report_id, 'user', v_suspension.user_id, 'user_reinstated', p_moderator_notes);
end;
$function$;

revoke all on function public.get_vudesk_active_suspensions() from public, anon;
revoke all on function public.reinstate_vudesk_user(uuid, text) from public, anon;
grant execute on function public.get_vudesk_active_suspensions() to authenticated;
grant execute on function public.reinstate_vudesk_user(uuid, text) to authenticated;

comment on function public.reinstate_vudesk_user(uuid, text) is
  'Lifts one active account suspension and writes an immutable moderation audit entry. Other active suspensions remain in force.';

commit;
