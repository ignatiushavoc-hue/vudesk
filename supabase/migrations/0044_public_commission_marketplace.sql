-- Public creator commission listings and authenticated client requests.
-- Run after 0043_commission_status_lifecycle.sql.

begin;

create table if not exists public.commission_listings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null check (char_length(btrim(description)) between 30 and 5000),
  category text not null default 'technical_other'
    check (category in (
      'clothing_fashion','accessories','rooms_furniture','textures_materials',
      'avatars_appearance','graphics_branding','animation_poses','technical_other'
    )),
  pricing_type text not null default 'quote'
    check (pricing_type in ('fixed','starting_at','quote')),
  price numeric(12,2) check (price is null or price >= 0),
  currency text not null default 'USD'
    check (currency in ('USD','NGN','EUR','GBP','CAD','AUD','OTHER','IMVU_CREDITS')),
  turnaround_days integer check (turnaround_days is null or turnaround_days between 1 and 365),
  status text not null default 'draft'
    check (status in ('draft','published','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_listing_price_shape check (
    (pricing_type = 'quote' and price is null) or
    (pricing_type in ('fixed','starting_at') and price is not null)
  )
);

create index if not exists commission_listings_public_idx
  on public.commission_listings (created_at desc)
  where status = 'published';
create index if not exists commission_listings_creator_idx
  on public.commission_listings (creator_id, updated_at desc);

alter table public.commission_listings enable row level security;
grant select on public.commission_listings to anon, authenticated;
grant insert, update on public.commission_listings to authenticated;

drop policy if exists "Anyone can view published commission listings" on public.commission_listings;
create policy "Anyone can view published commission listings"
  on public.commission_listings for select to anon, authenticated
  using (status = 'published');

drop policy if exists "Creators can view their own commission listings" on public.commission_listings;
create policy "Creators can view their own commission listings"
  on public.commission_listings for select to authenticated
  using (creator_id = (select auth.uid()));

drop policy if exists "Creators can create their own commission listings" on public.commission_listings;
create policy "Creators can create their own commission listings"
  on public.commission_listings for insert to authenticated
  with check (
    creator_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_creator = true
    )
  );

drop policy if exists "Creators can update their own commission listings" on public.commission_listings;
create policy "Creators can update their own commission listings"
  on public.commission_listings for update to authenticated
  using (creator_id = (select auth.uid()))
  with check (
    creator_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
  );

drop trigger if exists commission_listings_set_updated_at on public.commission_listings;
create trigger commission_listings_set_updated_at
  before update on public.commission_listings
  for each row execute function public.set_updated_at();

create table if not exists public.commission_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.commission_listings(id) on delete restrict,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 50 and 3000),
  budget numeric(12,2) check (budget is null or budget >= 0),
  currency text not null default 'USD'
    check (currency in ('USD','NGN','EUR','GBP','CAD','AUD','OTHER','IMVU_CREDITS')),
  status text not null default 'submitted'
    check (status in ('submitted','accepted','declined','withdrawn')),
  response_note text check (response_note is null or char_length(response_note) <= 2000),
  linked_commission_id uuid references public.commissions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_request_not_self check (client_id <> creator_id)
);

create index if not exists commission_requests_creator_idx
  on public.commission_requests (creator_id, status, created_at desc);
create index if not exists commission_requests_client_idx
  on public.commission_requests (client_id, created_at desc);
create unique index if not exists commission_requests_one_open_per_client_listing
  on public.commission_requests (listing_id, client_id)
  where status in ('submitted','accepted');

alter table public.commission_requests enable row level security;
grant select on public.commission_requests to authenticated;
revoke insert, update on public.commission_requests from authenticated;
grant insert (
  listing_id, creator_id, client_id, message, budget, currency
) on public.commission_requests to authenticated;
grant update (status, response_note) on public.commission_requests to authenticated;

drop policy if exists "Participants can view commission requests" on public.commission_requests;
create policy "Participants can view commission requests"
  on public.commission_requests for select to authenticated
  using (creator_id = (select auth.uid()) or client_id = (select auth.uid()));

drop policy if exists "Clients can submit commission requests" on public.commission_requests;
create policy "Clients can submit commission requests"
  on public.commission_requests for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and exists (
      select 1 from public.commission_listings l
      where l.id = listing_id
        and l.creator_id = creator_id
        and l.status = 'published'
        and l.creator_id <> (select auth.uid())
        and not public.vudesk_users_blocked((select auth.uid()), l.creator_id)
    )
  );

drop policy if exists "Creators can respond to commission requests" on public.commission_requests;
create policy "Creators can respond to commission requests"
  on public.commission_requests for update to authenticated
  using (creator_id = (select auth.uid()) and status = 'submitted')
  with check (
    creator_id = (select auth.uid())
    and status in ('accepted','declined')
    and not public.is_vudesk_account_suspended((select auth.uid()))
    and not public.vudesk_users_blocked(client_id, creator_id)
  );


-- Check both sides' suspension state inside a trusted trigger. The public
-- suspension helper intentionally allows callers to inspect only themselves.
create or replace function public.guard_commission_marketplace_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or new.client_id <> auth.uid() then
    raise exception 'Sign in with the account submitting this request.';
  end if;

  if public.is_vudesk_account_suspended(auth.uid()) then
    raise exception 'This account is currently suspended from VUDesk activity.';
  end if;

  if exists (
    select 1 from public.account_suspensions s
    where s.user_id = new.creator_id
      and s.lifted_at is null
      and (s.expires_at is null or s.expires_at > now())
  ) then
    raise exception 'This creator is currently unable to receive commission requests.';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_commission_marketplace_request() from public, anon, authenticated;
drop trigger if exists commission_requests_guard_suspensions on public.commission_requests;
create trigger commission_requests_guard_suspensions
  before insert on public.commission_requests
  for each row execute function public.guard_commission_marketplace_request();

drop trigger if exists commission_requests_set_updated_at on public.commission_requests;
create trigger commission_requests_set_updated_at
  before update on public.commission_requests
  for each row execute function public.set_updated_at();

comment on table public.commission_listings is
  'Public creator service listings. VUDesk introduces clients and creators; project agreements and payments remain direct.';
comment on table public.commission_requests is
  'Authenticated client requests for a creator listing. Request acceptance does not process or guarantee payment.';

commit;
