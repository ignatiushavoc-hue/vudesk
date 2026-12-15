-- VUDesk job listings foundation.
-- Adds job posts and optional external references without touching legacy commission data.
-- Requires migrations 0001-0005.

begin;

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles (id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) between 3 and 120),
  category text not null
    check (category in (
      'clothing_fashion',
      'accessories',
      'rooms_furniture',
      'textures_materials',
      'avatars_appearance',
      'graphics_branding',
      'animation_poses',
      'technical_other'
    )),
  job_type text not null
    check (job_type in ('one_off', 'ongoing')),
  description text not null
    check (char_length(btrim(description)) between 30 and 10000),
  requirements text
    check (requirements is null or char_length(requirements) <= 5000),
  budget_type text not null default 'not_specified'
    check (budget_type in ('fixed', 'range', 'negotiable', 'not_specified')),
  budget_min numeric(12, 2)
    check (budget_min is null or budget_min >= 0),
  budget_max numeric(12, 2)
    check (budget_max is null or budget_max >= 0),
  budget_currency text
    check (budget_currency is null or budget_currency in (
      'USD', 'NGN', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD',
      'ZAR', 'BRL', 'MXN', 'PHP', 'INR', 'JPY', 'CNY',
      'OTHER', 'IMVU_CREDITS'
    )),
  deadline date,
  positions_count integer not null default 1
    check (positions_count between 1 and 100),
  status text not null default 'draft'
    check (status in ('draft', 'open', 'paused', 'filled', 'closed', 'expired')),
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint jobs_budget_shape check (
    (
      budget_type = 'fixed'
      and budget_min is not null
      and budget_max is null
      and budget_currency is not null
    )
    or (
      budget_type = 'range'
      and budget_min is not null
      and budget_max is not null
      and budget_max >= budget_min
      and budget_currency is not null
    )
    or (
      budget_type in ('negotiable', 'not_specified')
      and budget_min is null
      and budget_max is null
    )
  )
);

create index if not exists jobs_public_listing_idx
  on public.jobs (created_at desc)
  where status = 'open';
create index if not exists jobs_poster_created_idx
  on public.jobs (poster_id, created_at desc);
create index if not exists jobs_category_status_idx
  on public.jobs (category, status, created_at desc);
create index if not exists jobs_expiry_idx
  on public.jobs (expires_at)
  where status in ('open', 'paused');

comment on table public.jobs is
  'Public job board listings. VUDesk provides discovery and introductions only; it does not process or guarantee transactions.';
comment on column public.jobs.budget_currency is
  'Real-world ISO currency code or IMVU_CREDITS. IMVU Credits are not equivalent to a real-world currency.';
comment on column public.jobs.positions_count is
  'Number of creators the poster is looking to hire; filling is declared manually by the poster.';
comment on column public.jobs.expires_at is
  'Set to 30 days after first publication and renewed when an expired listing is reopened.';

create or replace function public.prepare_job_listing()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.status = 'open' then
      new.published_at := now();
      new.expires_at := now() + interval '30 days';
    else
      new.published_at := null;
      new.expires_at := null;
    end if;
  else
    -- These fields are system-managed, not client-editable.
    new.id := old.id;
    new.poster_id := old.poster_id;
    new.created_at := old.created_at;

    if new.status = 'open' and old.status <> 'open' then
      if old.status = 'expired' then
        new.expires_at := now() + interval '30 days';
      elsif old.expires_at is null then
        new.expires_at := now() + interval '30 days';
      else
        new.expires_at := old.expires_at;
      end if;
      new.published_at := coalesce(old.published_at, now());
    else
      new.published_at := old.published_at;
      new.expires_at := old.expires_at;
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists jobs_prepare_listing on public.jobs;
create trigger jobs_prepare_listing
  before insert or update on public.jobs
  for each row
  execute function public.prepare_job_listing();

alter table public.jobs enable row level security;

grant select on public.jobs to anon, authenticated;
grant insert, update, delete on public.jobs to authenticated;

drop policy if exists "Anyone can browse open jobs" on public.jobs;
create policy "Anyone can browse open jobs"
  on public.jobs
  for select
  to anon, authenticated
  using (
    status = 'open'
    and expires_at > now()
  );

drop policy if exists "Posters can view all their own jobs" on public.jobs;
create policy "Posters can view all their own jobs"
  on public.jobs
  for select
  to authenticated
  using (poster_id = (select auth.uid()));

drop policy if exists "Authenticated users can create jobs for themselves" on public.jobs;
create policy "Authenticated users can create jobs for themselves"
  on public.jobs
  for insert
  to authenticated
  with check (poster_id = (select auth.uid()));

drop policy if exists "Posters can update their own jobs" on public.jobs;
create policy "Posters can update their own jobs"
  on public.jobs
  for update
  to authenticated
  using (poster_id = (select auth.uid()))
  with check (poster_id = (select auth.uid()));

drop policy if exists "Posters can delete their own draft jobs" on public.jobs;
create policy "Posters can delete their own draft jobs"
  on public.jobs
  for delete
  to authenticated
  using (
    poster_id = (select auth.uid())
    and status = 'draft'
  );

-- Optional references are URLs for now. Upload-backed references will use a
-- dedicated storage policy rather than making arbitrary files public.
create table if not exists public.job_references (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  reference_type text not null
    check (reference_type in ('image', 'link')),
  url text not null
    check (
      char_length(url) <= 2048
      and url ~* '^https?://'
    ),
  label text
    check (label is null or char_length(label) <= 120),
  created_at timestamptz not null default now()
);

create index if not exists job_references_job_created_idx
  on public.job_references (job_id, created_at);

alter table public.job_references enable row level security;

grant select on public.job_references to anon, authenticated;
grant insert, update, delete on public.job_references to authenticated;

drop policy if exists "Anyone can view references for public open jobs" on public.job_references;
create policy "Anyone can view references for public open jobs"
  on public.job_references
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.status = 'open'
        and jobs.expires_at > now()
    )
  );

drop policy if exists "Posters can view references for their own jobs" on public.job_references;
create policy "Posters can view references for their own jobs"
  on public.job_references
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.poster_id = (select auth.uid())
    )
  );

drop policy if exists "Posters can add references to their own jobs" on public.job_references;
create policy "Posters can add references to their own jobs"
  on public.job_references
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.poster_id = (select auth.uid())
    )
  );

drop policy if exists "Posters can update references for their own jobs" on public.job_references;
create policy "Posters can update references for their own jobs"
  on public.job_references
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.poster_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.poster_id = (select auth.uid())
    )
  );

drop policy if exists "Posters can delete references for their own jobs" on public.job_references;
create policy "Posters can delete references for their own jobs"
  on public.job_references
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.jobs
      where jobs.id = job_references.job_id
        and jobs.poster_id = (select auth.uid())
    )
  );

commit;
