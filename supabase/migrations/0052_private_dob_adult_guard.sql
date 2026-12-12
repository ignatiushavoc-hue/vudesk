-- Keep self-reported DOB values within the platform's adult eligibility rule.
-- This does not provide independent age verification.
begin;

create or replace function public.guard_private_user_data_dob()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.date_of_birth is null then
    raise exception 'A date of birth is required.';
  end if;

  if new.date_of_birth < date '1900-01-01'
     or (new.date_of_birth + interval '18 years')::date > current_date then
    raise exception 'VUDesk is only available to people aged 18 or older.';
  end if;

  if tg_op = 'UPDATE'
     and new.date_of_birth is distinct from old.date_of_birth
     and old.age_assurance_status <> 'not_started'
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Date of birth cannot be changed after age assurance has started.';
  end if;

  return new;
end;
$$;

commit;
