-- Keep report outcomes consistent with the moderation action actually taken.
-- A report cannot be marked actioned without an action, or dismissed while
-- simultaneously hiding content/suspending an account.

begin;

create or replace function public.resolve_vudesk_report(
  p_report_id uuid,
  p_status text,
  p_moderator_notes text default null,
  p_action text default 'none',
  p_suspend_days integer default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_report public.reports%rowtype;
  v_actor uuid := auth.uid();
  v_action_target_type text;
  v_action_target_id uuid;
begin
  if v_actor is null or not public.is_vudesk_moderator() then
    raise exception 'Moderator access is required.';
  end if;

  if p_status not in ('reviewing', 'actioned', 'dismissed') then
    raise exception 'Invalid report status.';
  end if;

  if p_action not in ('none', 'hide_content', 'suspend_user') then
    raise exception 'Invalid moderation action.';
  end if;

  if (p_status = 'actioned' and p_action = 'none')
     or (p_status <> 'actioned' and p_action <> 'none') then
    raise exception 'An actioned report must include a moderation action. Reviewing and dismissed reports cannot apply an action.';
  end if;

  if p_moderator_notes is not null and char_length(p_moderator_notes) > 2000 then
    raise exception 'Moderator notes are too long.';
  end if;

  if p_action = 'hide_content'
     and p_suspend_days is not null then
    raise exception 'Suspension duration is only valid when suspending an account.';
  end if;

  select *
    into v_report
    from public.reports r
   where r.id = p_report_id
   for update;

  if not found then
    raise exception 'Report not found.';
  end if;

  if v_report.status in ('actioned', 'dismissed') then
    raise exception 'This report has already been resolved.';
  end if;

  if p_action = 'hide_content' then
    if v_report.target_type = 'job' then
      update public.jobs set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'job';
      v_action_target_id := v_report.target_id;
    elsif v_report.target_type = 'profile' then
      update public.profiles set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'profile';
      v_action_target_id := v_report.target_id;
    elsif v_report.target_type = 'application' then
      update public.job_applications set moderation_hidden = true where id = v_report.target_id;
      v_action_target_type := 'application';
      v_action_target_id := v_report.target_id;
    else
      raise exception 'This report type cannot be hidden directly. Suspend the reported account or dismiss the report.';
    end if;

    if not found then
      raise exception 'The reported content no longer exists.';
    end if;

    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, v_action_target_type, v_action_target_id, 'content_removed', p_moderator_notes);

  elsif p_action = 'suspend_user' then
    if v_report.target_user_id is null then
      raise exception 'This report has no target account to suspend.';
    end if;

    if p_suspend_days is not null and p_suspend_days not between 1 and 365 then
      raise exception 'Suspension duration must be between 1 and 365 days, or null for indefinite.';
    end if;

    insert into public.account_suspensions
      (user_id, reason, expires_at, created_by, report_id)
    values
      (
        v_report.target_user_id,
        coalesce(p_moderator_notes, v_report.reason),
        case when p_suspend_days is null then null else now() + make_interval(days => p_suspend_days) end,
        v_actor,
        v_report.id
      );

    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, 'user', v_report.target_user_id, 'user_suspended', p_moderator_notes);
  end if;

  update public.reports
     set status = p_status,
         moderator_notes = p_moderator_notes
   where id = v_report.id;

  if p_status = 'dismissed' then
    insert into public.moderation_actions
      (moderator_id, report_id, target_type, target_id, action, notes)
    values
      (v_actor, v_report.id, v_report.target_type, v_report.target_id, 'report_dismissed', p_moderator_notes);
  end if;
end;
$function$;

revoke all on function public.resolve_vudesk_report(uuid, text, text, text, integer) from public, anon;
grant execute on function public.resolve_vudesk_report(uuid, text, text, text, integer) to authenticated;

commit;
