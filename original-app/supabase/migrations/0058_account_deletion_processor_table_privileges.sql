-- 0058_account_deletion_processor_table_privileges.sql
-- The trusted account-deletion Edge Function uses the service_role key.
-- Explicitly grant the minimum table privileges it needs for its scoped work.

grant select, update on table public.profiles to service_role;
grant select, update on table public.jobs to service_role;
grant select, update on table public.commission_listings to service_role;

-- account_deletion_requests already grants ALL to service_role in migration 0054.
