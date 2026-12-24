create table public.vaults (
  contract_id text primary key check (contract_id ~ '^C[A-Z2-7]{55}$'),
  name text not null check (char_length(name) between 1 and 80),
  network text not null check (network in ('testnet', 'mainnet')),
  creator text not null check (creator ~ '^G[A-Z2-7]{55}$'),
  threshold integer not null check (threshold between 1 and 100),
  members jsonb not null check (jsonb_typeof(members) = 'array'),
  transaction_hash text not null unique check (transaction_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

alter table public.vaults enable row level security;

create policy "Vault metadata is publicly readable"
  on public.vaults
  for select
  to anon, authenticated
  using (true);

grant select on public.vaults to anon, authenticated;
revoke insert, update, delete on public.vaults from anon, authenticated;
