alter table public.withdrawal_automations
  add column if not exists automation_id integer check (automation_id >= 0);

create unique index if not exists withdrawal_automations_onchain_id_idx
  on public.withdrawal_automations (network, contract_id, automation_id)
  where automation_id is not null;
