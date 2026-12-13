-- Keep the reopen function description aligned with the removal of payment tracking.

comment on function public.reopen_commission(uuid) is
  'Allows only the commission creator to reopen a terminal commission, returning it to Discussion without changing the project details.';
