-- Support contact-request lookups and application dashboard joins across every status.
-- The existing unique index only covers pending requests.

begin;

create index if not exists contact_requests_application_created_idx
  on public.contact_requests (application_id, created_at);

commit;
