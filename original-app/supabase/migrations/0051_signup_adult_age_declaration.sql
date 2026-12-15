-- Require an adult age declaration at account creation.
-- This stores a self-reported DOB privately; it is NOT independent age verification.
-- Requires 0005_account_foundation.sql.

begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date_of_birth date;
begin
  begin
    v_date_of_birth := nullif(new.raw_user_meta_data ->> 'date_of_birth', '')::date;
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'Enter a valid date of birth.';
  end;

  if v_date_of_birth is null then
    raise exception 'A date of birth is required to create a VUDesk account.';
  end if;

  if v_date_of_birth < date '1900-01-01'
     or (v_date_of_birth + interval '18 years')::date > current_date then
    raise exception 'VUDesk is only available to people aged 18 or older.';
  end if;

  insert into public.profiles (id, display_name, imvu_username)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'imvu_username'), '')
  )
  on conflict (id) do nothing;

  insert into public.private_user_data (user_id, date_of_birth)
  values (new.id, v_date_of_birth)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

commit;
