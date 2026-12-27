create table public.withdrawal_automations (
  id uuid primary key default gen_random_uuid(),
  network text not null check (network in ('testnet', 'mainnet')),
  contract_id text not null references public.vaults(contract_id) on delete cascade,
  automation_id integer not null check (automation_id >= 0),
  name text not null check (char_length(name) between 1 and 80),
  token text not null check (token ~ '^C[A-Z2-7]{55}$'),
  recipient text not null check (recipient ~ '^G[A-Z2-7]{55}$'),
  amount numeric(38, 0) not null check (amount > 0),
  interval_seconds integer not null check (interval_seconds between 60 and 31536000),
  next_run_at timestamptz not null,
  enabled boolean not null default true,
  created_by text not null check (created_by ~ '^G[A-Z2-7]{55}$'),
  created_at timestamptz not null default now()
);

create index withdrawal_automations_due_idx
  on public.withdrawal_automations (network, next_run_at)
  where enabled;

alter table public.withdrawal_automations enable row level security;

create policy "Automation intents are publicly readable"
  on public.withdrawal_automations
  for select to anon, authenticated using (true);

grant select on public.withdrawal_automations to anon, authenticated;
revoke insert, update, delete on public.withdrawal_automations from anon, authenticated;
