-- Add creator-defined intake questions to public commission listings.
-- Answers are validated against the published listing on the database, not only in the browser.

begin;

alter table public.commission_listings
  add column if not exists form_questions jsonb not null default '[]'::jsonb;

alter table public.commission_requests
  add column if not exists answers jsonb not null default '{}'::jsonb;

alter table public.commission_requests
  drop constraint if exists commission_requests_answers_object;
alter table public.commission_requests
  add constraint commission_requests_answers_object
  check (jsonb_typeof(answers) = 'object');

grant insert (answers) on public.commission_requests to authenticated;

create or replace function public.validate_commission_listing_questions()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_question jsonb;
  v_id text;
  v_ids text[] := array[]::text[];
begin
  if new.form_questions is null or jsonb_typeof(new.form_questions) <> 'array' then
    raise exception 'Commission form questions must be a JSON array.';
  end if;
  if jsonb_array_length(new.form_questions) > 8 then
    raise exception 'A commission form can contain up to 8 questions.';
  end if;

  for v_question in select value from jsonb_array_elements(new.form_questions)
  loop
    if jsonb_typeof(v_question) <> 'object'
       or jsonb_typeof(v_question->'id') is distinct from 'string'
       or jsonb_typeof(v_question->'label') is distinct from 'string'
       or jsonb_typeof(v_question->'type') is distinct from 'string'
       or jsonb_typeof(v_question->'required') is distinct from 'boolean' then
      raise exception 'Each form question must include an ID, label, type and required setting.';
    end if;
    v_id := v_question->>'id';
    if char_length(v_id) < 1 or char_length(v_id) > 64
       or char_length(btrim(v_question->>'label')) < 1
       or char_length(v_question->>'label') > 120
       or v_question->>'type' not in ('short','long') then
      raise exception 'A form question has invalid text or type.';
    end if;
    if v_id = any(v_ids) then
      raise exception 'Form question IDs must be unique.';
    end if;
    v_ids := array_append(v_ids, v_id);
  end loop;
  return new;
end;
$function$;

revoke all on function public.validate_commission_listing_questions() from public, anon, authenticated;
drop trigger if exists commission_listings_validate_questions on public.commission_listings;
create trigger commission_listings_validate_questions
  before insert or update of form_questions on public.commission_listings
  for each row execute function public.validate_commission_listing_questions();

create or replace function public.validate_commission_request_answers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_questions jsonb;
  v_question jsonb;
  v_key text;
  v_value jsonb;
  v_allowed text[] := array[]::text[];
begin
  if new.answers is null or jsonb_typeof(new.answers) <> 'object' then
    raise exception 'Commission form answers must be a JSON object.';
  end if;
  if (select count(*) from jsonb_object_keys(new.answers)) > 8 then
    raise exception 'A commission request can contain at most 8 answers.';
  end if;

  select form_questions into v_questions
  from public.commission_listings
  where id = new.listing_id
    and creator_id = new.creator_id
    and status = 'published';

  if not found then
    raise exception 'This commission listing is no longer accepting requests.';
  end if;

  for v_question in select value from jsonb_array_elements(v_questions)
  loop
    v_key := v_question->>'id';
    v_allowed := array_append(v_allowed, v_key);
    v_value := new.answers->v_key;

    if coalesce((v_question->>'required')::boolean, false)
       and (v_value is null or jsonb_typeof(v_value) <> 'string' or char_length(btrim(v_value#>>'{}')) = 0) then
      raise exception 'Please answer the required question: %', v_question->>'label';
    end if;

    if v_value is not null and (
      jsonb_typeof(v_value) <> 'string'
      or char_length(v_value#>>'{}') > 2000
    ) then
      raise exception 'A commission form answer is too long or invalid.';
    end if;
  end loop;

  if exists (
    select 1 from jsonb_object_keys(new.answers) as keys(answer_key)
    where not (keys.answer_key = any(v_allowed))
  ) then
    raise exception 'The request contains answers for questions that are not on this listing.';
  end if;

  return new;
end;
$function$;

revoke all on function public.validate_commission_request_answers() from public, anon, authenticated;
drop trigger if exists commission_requests_validate_answers on public.commission_requests;
create trigger commission_requests_validate_answers
  before insert on public.commission_requests
  for each row execute function public.validate_commission_request_answers();

comment on column public.commission_listings.form_questions is
  'Creator-defined request intake questions. Up to eight short/long text questions.';
comment on column public.commission_requests.answers is
  'Client answers to the creator-defined intake questions for the selected listing.';

commit;
