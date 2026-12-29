# Astral

Astral is a shared treasury app built on Stellar and Soroban. Teams create
vaults, hold and transfer assets, set withdrawal approval thresholds, and
coordinate member approvals. Recurring withdrawals can be approved as
on-chain grants with a fixed cadence and budget.

## Who it is for

Astral is for groups that manage funds together, such as DAOs, community
projects, small organizations, and teams. Vault members use their Stellar
wallets to propose and approve withdrawals. The app currently targets Stellar
Testnet.

## What it does

- Creates shared vaults with member lists and approval thresholds.
- Shows registered vaults, members, and on-chain asset balances.
- Supports asset deposits and quorum-approved withdrawals.
- Lets vault members update withdrawal limits and approve recurring grants.
- Uses an API and Supabase registry for vault display names and member labels;
  contract state remains on Stellar.

The Analytics page is present, but historical activity reporting is not yet
available.

## Run locally

You need Node.js 22.23.4 or newer, pnpm, and a Stellar wallet configured for
Testnet. To use the full app locally, run the frontend and backend in separate
terminals.

### 1. Configure the frontend

```sh
cd frontend
pnpm install
cp .env.example .env.local
```

Set `VITE_API_URL` to the backend URL (default `http://localhost:3000`). Check
that the factory ID, network, RPC URL, and token IDs in `.env.local` match the
Testnet deployment you intend to use.

### 2. Configure and start the backend

```sh
cd backend
cp .env.example .env
```

Fill in the Supabase project URL, publishable key, and server-only secret key.
Keep the secret key in the backend only. Configure the Stellar network and
factory values to match the frontend.

Apply the Supabase migrations as described in the
[backend setup guide](./backend/README.md), then start the API:

```sh
cd backend
pnpm install
pnpm dev
```

### 3. Start the frontend

In a second terminal:

```sh
cd frontend
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). Connect a Testnet wallet
to create or access vaults. To prepare the local Stellar CLI member identities
used for on-chain development, run `./accounts.sh` from the repository root.

## Developer commands

From `frontend/`:

```sh
pnpm typecheck
pnpm lint
pnpm build
```

To build and test the Soroban contracts, see
[`contracts/AGENTS.md`](./contracts/AGENTS.md). Backend configuration,
migrations, and API details are in the [backend README](./backend/README.md).

<img width="1200" height="780" alt="astral-architecture" src="https://github.com/user-attachments/assets/1dea7e66-3ef3-4736-8b0e-808d9d136549" />

<img width="1200" height="780" alt="astral-architecture-animated" src="https://github.com/user-attachments/assets/0b6b5e50-8577-4868-8b47-2491d0ccf3b4" />

<img width="1200" height="324" alt="astral-withdrawal-flow" src="https://github.com/user-attachments/assets/ed0a2ae7-186d-4a15-9e1a-7f0865d03b7c" />

<img width="1200" height="362" alt="astral-recurring-flow" src="https://github.com/user-attachments/assets/5cb6e622-549d-49b4-8f72-b0fe4f4f0ea5" />

<img width="1200" height="300" alt="astral-banner" src="https://github.com/user-attachments/assets/ae9c8a56-350a-4e25-8fe7-687a1a1e31cb" />

<img width="1200" height="280" alt="astral-pillars" src="https://github.com/user-attachments/assets/dd664b51-a3b5-4482-a0b4-a7b8f011cca8" />
