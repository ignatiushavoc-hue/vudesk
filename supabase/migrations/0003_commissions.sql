-- VUDesk commission records and payment history
-- Run this migration in the Supabase SQL Editor after 0001_profiles.sql.
-- Commission records are private to the creator who manages them.
-- Client-facing access and shared workflows will be added in a later migration.

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text,
  client_name text not null check (char_length(btrim(client_name)) between 1 and 120),
  client_imvu_username text,
  status text not null default 'discussion'
    check (status in (
      'request_submitted',
      'under_review',
      'creator_selected',
      'discussion',
      'awaiting_payment',
      'in_progress',
      'revision_requested',
      'paused',
      'ready_for_delivery',
      'completed',
      'declined',
      'cancelled',
      'expired'
    )),
  source text not null default 'manual'
    check (source in ('manual', 'public_form', 'commission_board')),
  amount numeric(12, 2)
    check (amount is null or amount >= 0),
  currency text not null default 'USD'
    check (currency in ('USD', 'NGN', 'EUR', 'GBP', 'CAD', 'AUD', 'OTHER', 'IMVU_CREDITS')),
  due_date date,
  delivery_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists commissions_creator_created_idx
  on public.commissions (creator_id, created_at desc);
create index if not exists commissions_creator_status_idx
  on public.commissions (creator_id, status);
create index if not exists commissions_creator_due_date_idx
  on public.commissions (creator_id, due_date)
  where due_date is not null;

alter table public.commissions enable row level security;

grant select, insert, update, delete on public.commissions to authenticated;

drop policy if exists "Creators can view their own commissions" on public.commissions;
create policy "Creators can view their own commissions"
  on public.commissions for select to authenticated
  using ((select auth.uid()) = creator_id);

drop policy if exists "Creators can create their own commissions" on public.commissions;
create policy "Creators can create their own commissions"
  on public.commissions for insert to authenticated
  with check ((select auth.uid()) = creator_id);

drop policy if exists "Creators can update their own commissions" on public.commissions;
create policy "Creators can update their own commissions"
  on public.commissions for update to authenticated
  using ((select auth.uid()) = creator_id)
  with check ((select auth.uid()) = creator_id);

drop policy if exists "Creators can delete their own commissions" on public.commissions;
create policy "Creators can delete their own commissions"
  on public.commissions for delete to authenticated
  using ((select auth.uid()) = creator_id);

drop trigger if exists commissions_set_updated_at on public.commissions;
create trigger commissions_set_updated_at
  before update on public.commissions
  for each row
  execute function public.set_updated_at();

-- Each row is one payment or refund entry. Payment status is derived from
-- the sum of these entries rather than stored as a second, potentially stale value.
create table if not exists public.commission_payments (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.commissions (id) on delete cascade,
  entry_type text not null default 'payment'
    check (entry_type in ('payment', 'refund')),
  amount numeric(12, 2) not null check (amount > 0),
  payment_method text,
  reference text,
  notes text,
  recorded_at timestamptz not null default now()
);

create index if not exists commission_payments_commission_date_idx
  on public.commission_payments (commission_id, recorded_at desc);

alter table public.commission_payments enable row level security;

grant select, insert, update, delete on public.commission_payments to authenticated;

drop policy if exists "Creators can view payments for their commissions" on public.commission_payments;
create policy "Creators can view payments for their commissions"
  on public.commission_payments for select to authenticated
  using (
    exists (
      select 1
      from public.commissions
      where commissions.id = commission_payments.commission_id
        and commissions.creator_id = (select auth.uid())
    )
  );

drop policy if exists "Creators can add payments to their commissions" on public.commission_payments;
create policy "Creators can add payments to their commissions"
  on public.commission_payments for insert to authenticated
  with check (
    exists (
      select 1
      from public.commissions
      where commissions.id = commission_payments.commission_id
        and commissions.creator_id = (select auth.uid())
    )
  );

drop policy if exists "Creators can update payments for their commissions" on public.commission_payments;
create policy "Creators can update payments for their commissions"
  on public.commission_payments for update to authenticated
  using (
    exists (
      select 1
      from public.commissions
      where commissions.id = commission_payments.commission_id
        and commissions.creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.commissions
      where commissions.id = commission_payments.commission_id
        and commissions.creator_id = (select auth.uid())
    )
  );

drop policy if exists "Creators can delete payments for their commissions" on public.commission_payments;
create policy "Creators can delete payments for their commissions"
  on public.commission_payments for delete to authenticated
  using (
    exists (
      select 1
      from public.commissions
      where commissions.id = commission_payments.commission_id
        and commissions.creator_id = (select auth.uid())
    )
  );
