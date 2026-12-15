-- Shared commission access and participant conversations.
-- Run after 0003_commissions.sql in the Supabase SQL Editor.

alter table public.commissions
  add column if not exists client_profile_id uuid references public.profiles(id) on delete set null;

create index if not exists commissions_client_profile_idx
  on public.commissions (client_profile_id)
  where client_profile_id is not null;

-- A separate SELECT policy is intentionally additive: creators retain access,
-- and a verified linked client can read only their own commission.
drop policy if exists "Linked clients can view their commissions" on public.commissions;
create policy "Linked clients can view their commissions"
  on public.commissions for select to authenticated
  using ((select auth.uid()) = client_profile_id);

create table if not exists public.commission_invites (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.commissions(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  constraint commission_invites_acceptance_pair
    check ((accepted_by is null and accepted_at is null) or (accepted_by is not null and accepted_at is not null))
);

create index if not exists commission_invites_commission_idx
  on public.commission_invites (commission_id, created_at desc);

alter table public.commission_invites enable row level security;
-- No direct table grants or policies: invite creation/acceptance goes through
-- narrowly scoped functions so tokens and invite records are not enumerable.

create or replace function public.create_commission_invite(p_commission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.';
  end if;

  if not exists (
    select 1 from public.commissions c
    where c.id = p_commission_id and c.creator_id = auth.uid()
      and c.client_profile_id is null
  ) then
    raise exception 'Commission not found or a client is already linked.';
  end if;

  insert into public.commission_invites (commission_id, created_by)
  values (p_commission_id, auth.uid())
  returning token into v_token;

  return v_token;
end;
$$;

create or replace function public.accept_commission_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.commission_invites%rowtype;
  v_creator_id uuid;
begin
  if auth.uid() is null then
    raise exception 'You must sign in before accepting an invitation.';
  end if;

  select * into v_invite
  from public.commission_invites
  where token = p_token
  for update;

  if not found then
    raise exception 'This invitation is invalid.';
  end if;

  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = auth.uid() then
      return v_invite.commission_id;
    end if;
    raise exception 'This invitation has already been used.';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'This invitation has expired.';
  end if;

  select creator_id into v_creator_id
  from public.commissions
  where id = v_invite.commission_id
  for update;

  if v_creator_id is null or v_creator_id = auth.uid() then
    raise exception 'This invitation cannot be accepted by this account.';
  end if;

  update public.commissions
  set client_profile_id = auth.uid()
  where id = v_invite.commission_id
    and client_profile_id is null;

  if not found then
    raise exception 'A client account is already linked to this commission.';
  end if;

  update public.commission_invites
  set accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;

  return v_invite.commission_id;
end;
$$;

revoke all on function public.create_commission_invite(uuid) from public, anon;
revoke all on function public.accept_commission_invite(uuid) from public, anon;
grant execute on function public.create_commission_invite(uuid) to authenticated;
grant execute on function public.accept_commission_invite(uuid) to authenticated;

create table if not exists public.commission_messages (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.commissions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists commission_messages_conversation_idx
  on public.commission_messages (commission_id, created_at asc);

alter table public.commission_messages enable row level security;
grant select, insert on public.commission_messages to authenticated;

drop policy if exists "Commission participants can read messages" on public.commission_messages;
create policy "Commission participants can read messages"
  on public.commission_messages for select to authenticated
  using (
    exists (
      select 1 from public.commissions c
      where c.id = commission_messages.commission_id
        and (c.creator_id = (select auth.uid()) or c.client_profile_id = (select auth.uid()))
    )
  );

drop policy if exists "Commission participants can send messages" on public.commission_messages;
create policy "Commission participants can send messages"
  on public.commission_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.commissions c
      where c.id = commission_messages.commission_id
        and (c.creator_id = (select auth.uid()) or c.client_profile_id = (select auth.uid()))
    )
  );
