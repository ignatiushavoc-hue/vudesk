-- Restrict user updates to fields exposed by normal profile and job workflows.
-- Moderation and system-managed fields must never be writable by account owners.
-- Additive hardening migration; preserves existing RLS ownership policies.

begin;

-- Profiles: users may edit their public profile, but not moderation flags,
-- legacy role flags, identity keys, or timestamps.
revoke update on table public.profiles from authenticated;
grant update (
  display_name,
  imvu_username,
  avatar_url,
  banner_url,
  bio,
  availability,
  profile_visibility,
  specialties,
  services
) on table public.profiles to authenticated;

-- Jobs: users may edit listing content and its controlled lifecycle status,
-- but not ownership, moderation state, publication timestamps, or expiry.
revoke update on table public.jobs from authenticated;
grant update (
  title,
  category,
  job_type,
  description,
  requirements,
  budget_type,
  budget_min,
  budget_max,
  budget_currency,
  deadline,
  positions_count,
  status,
  skills
) on table public.jobs to authenticated;

comment on column public.profiles.moderation_hidden is
  'Moderator-controlled. Account owners cannot change this field.';
comment on column public.jobs.moderation_hidden is
  'Moderator-controlled. Job posters cannot change this field.';

commit;
