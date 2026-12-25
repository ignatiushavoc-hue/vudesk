-- One editable 1–5 star rating per signed-in account and public creator.
begin;

create table if not exists public.creator_ratings (
  creator_id uuid not null references public.profiles(id) on delete cascade,
  rater_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (creator_id, rater_id),
  constraint creator_ratings_no_self_rating check (creator_id <> rater_id)
);
create index if not exists creator_ratings_rater_id_idx
  on public.creator_ratings (rater_id);

alter table public.creator_ratings enable row level security;
revoke all on table public.creator_ratings from anon, authenticated;
grant select on table public.creator_ratings to authenticated;

drop policy if exists "Users can read their own creator ratings" on public.creator_ratings;
create policy "Users can read their own creator ratings"
  on public.creator_ratings for select to authenticated
  using (rater_id = (select auth.uid()));

drop trigger if exists creator_ratings_set_updated_at on public.creator_ratings;
create trigger creator_ratings_set_updated_at
  before update on public.creator_ratings
  for each row execute function public.set_updated_at();

create or replace function public.submit_creator_rating(p_creator_id uuid, p_rating integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rater_id uuid := auth.uid();
begin
  if v_rater_id is null then
    raise exception 'Sign in to rate a creator.';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Choose a rating from 1 to 5 stars.';
  end if;
  if p_creator_id = v_rater_id then
    raise exception 'You cannot rate your own profile.';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_creator_id
      and p.profile_visibility = 'public'
      and p.moderation_hidden = false
      and p.account_deleted_at is null
  ) then
    raise exception 'This creator profile is not available for ratings.';
  end if;

  insert into public.creator_ratings (creator_id, rater_id, rating)
  values (p_creator_id, v_rater_id, p_rating::smallint)
  on conflict (creator_id, rater_id)
  do update set rating = excluded.rating, updated_at = now();
end;
$$;

revoke all on function public.submit_creator_rating(uuid, integer) from public, anon;
grant execute on function public.submit_creator_rating(uuid, integer) to authenticated;

create or replace function public.get_creator_rating_summaries()
returns table (creator_id uuid, rating_count bigint, average_rating numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select r.creator_id,
         count(*)::bigint as rating_count,
         round(avg(r.rating)::numeric, 1) as average_rating
  from public.creator_ratings r
  join public.profiles p on p.id = r.creator_id
  where p.profile_visibility = 'public'
    and p.moderation_hidden = false
    and p.account_deleted_at is null
  group by r.creator_id;
$$;

revoke all on function public.get_creator_rating_summaries() from public;
grant execute on function public.get_creator_rating_summaries() to anon, authenticated;

commit;
