![Astral banner](https://github.com/user-attachments/assets/ae9c8a56-350a-4e25-8fe7-687a1a1e31cb)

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

![Core pillars](https://github.com/user-attachments/assets/dd664b51-a3b5-4482-a0b4-a7b8f011cca8)

- Creates shared vaults with member lists and approval thresholds.
- Shows registered vaults, members, and on-chain asset balances.
- Supports asset deposits and quorum-approved withdrawals.
- Lets vault members update withdrawal limits and approve recurring grants.
- Uses an API and Supabase registry for vault display names and member labels;
  contract state remains on Stellar.

The Analytics page is present, but historical activity reporting is not yet
available.

## Architecture

![Architecture diagram](https://github.com/user-attachments/assets/0b6b5e50-8577-4868-8b47-2491d0ccf3b4)

Astral has four parts, and only the contracts control funds:

- **Contracts (Rust, Soroban):** A factory deploys a treasury contract for each vault. That contract holds the funds and enforces membership, approvals, and recurring grants.
- **Frontend (React 19, TypeScript, Vite):** Members manage vaults here and sign actions with their own wallets through Stellar Wallets Kit.
- **Backend (Express 5, Stellar RPC):** Before registering a vault, the API verifies the factory transaction and the deployed member set and threshold. An optional keeper submits due grant payments.
- **Database (Supabase):** Stores public metadata such as vault names and member labels. It cannot authorize a transfer.

## Example workflows

### Withdrawal: a one-off payment

![Withdrawal workflow](https://github.com/user-attachments/assets/ed0a2ae7-186d-4a15-9e1a-7f0865d03b7c)

### Recurring pay: a scheduled grant

![Recurring pay workflow](https://github.com/user-attachments/assets/5cb6e622-549d-49b4-8f72-b0fe4f4f0ea5)

## Verify on Testnet

| Item                             | Value                                                                                                                                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Factory contract ID              | [`CDZNK27PZK7CJDJCMRPX3DPZQINIBJ7NNUGC4GLRYT6PZU7LBPK4NWMH`](https://stellar.expert/explorer/testnet/contract/CDZNK27PZK7CJDJCMRPX3DPZQINIBJ7NNUGC4GLRYT6PZU7LBPK4NWMH)                                  |
| Example vault contract ID        | [`CB7T4UNHYWTGY66TU3U2NTKD5UJ75MLINCCCLD224ECSVDILOCUUPBCC`](https://stellar.expert/explorer/testnet/contract/CB7T4UNHYWTGY66TU3U2NTKD5UJ75MLINCCCLD224ECSVDILOCUUPBCC) (`Astral Demo Treasury`, 2-of-3) |
| Vault creation transaction       | [`b896e7a78505e3b388fe59a9556de95594d6c29a535418d47594f0fc9a41891b`](https://stellar.expert/explorer/testnet/tx/b896e7a78505e3b388fe59a9556de95594d6c29a535418d47594f0fc9a41891b)                        |
| Deposit transaction              | [`66e67e959dd8b41409347f280b1092d84e1e420d0992e09f18684edf48a84454`](https://stellar.expert/explorer/testnet/tx/66e67e959dd8b41409347f280b1092d84e1e420d0992e09f18684edf48a84454)                        |
| Withdrawal execution transaction | [`09c606d34c5298d5d4fe82b9caf6286d2ec6ea43bd20f08a84626f5ca4f96331`](https://stellar.expert/explorer/testnet/tx/09c606d34c5298d5d4fe82b9caf6286d2ec6ea43bd20f08a84626f5ca4f96331)                        |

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
