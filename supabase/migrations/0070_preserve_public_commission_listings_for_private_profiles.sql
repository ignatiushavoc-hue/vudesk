-- Evaluate commission-listing visibility without applying the creator's
-- profile SELECT policy. A private profile does not make an explicitly
-- published commission listing private; moderation and deletion still hide it.

begin;

create or replace function public.vudesk_public_commission_listing_visible(
  p_listing_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
      from public.commission_listings l
      join public.profiles p on p.id = l.creator_id
     where l.id = p_listing_id
       and l.status = 'published'
       and p.moderation_hidden = false
       and p.account_deleted_at is null
  );
$function$;

revoke all on function public.vudesk_public_commission_listing_visible(uuid)
  from public;
grant execute on function public.vudesk_public_commission_listing_visible(uuid)
  to anon, authenticated;

drop policy if exists "Anyone can view published commission listings"
  on public.commission_listings;

create policy "Anyone can view published commission listings"
  on public.commission_listings
  for select
  to anon, authenticated
  using (
    public.vudesk_public_commission_listing_visible(id)
  );

comment on function public.vudesk_public_commission_listing_visible(uuid) is
  'Returns only whether a specific listing is publicly visible; checks creator moderation/deletion state without exposing profile data or depending on profile visibility.';

commit;
