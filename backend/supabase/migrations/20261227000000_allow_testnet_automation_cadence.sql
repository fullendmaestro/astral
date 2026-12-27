alter table public.withdrawal_automations
  drop constraint if exists withdrawal_automations_interval_seconds_check;

alter table public.withdrawal_automations
  add constraint withdrawal_automations_interval_seconds_check
  check (interval_seconds between 60 and 31536000);
