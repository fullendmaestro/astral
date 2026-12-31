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

This is a Testnet work in progress. The repository currently has no license
file; add the project’s chosen open-source license before presenting it as an
open-source submission.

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

## How to run

You need Node.js 22.23.4 or newer, pnpm 12.30.1, a Stellar wallet configured
for Testnet, and a Supabase project. The frontend and backend use the Testnet
factory, RPC, and token defaults shown in their checked-in environment
examples.

### Configure the app

From the repository root, install dependencies and copy the example
environment files:

```sh
cd frontend && pnpm install && cp .env.example .env.local
cd ../backend && pnpm install && cp .env.example .env
```

The frontend example sets `VITE_API_URL`, the Testnet network and RPC, the
factory ID, and the USDC and XLM contract IDs. The app has a built-in Testnet
EURC contract ID. In `backend/.env`, fill in `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SECRET_KEY`. Keep
the secret key out of the frontend and do not commit either env file. The
other backend values already point to the Testnet factory and local API
defaults.

Apply the Supabase migrations before using the registry or automation API.
Follow the [backend setup guide](./backend/README.md#apply-the-supabase-migrations)
to link the project and push migrations.

### Start the demo

From the repository root, run this command to start the API and Vite app:

```sh
pnpm --dir backend dev & pnpm --dir frontend dev
```

Open [http://localhost:5173](http://localhost:5173), connect a Testnet wallet,
and create or open a vault. The API listens at `http://localhost:3000` by
default.

## Testnet CLI wallets and Varial

The CLI scripts are optional; they prepare local Testnet accounts for
development and demos. Run them from the repository root, in this order:

```sh
./scripts/accounts.sh
./scripts/swap-fund.sh
```

`accounts.sh` creates and funds `alice`, `bob`, `carol`, `dave`, `eve`, `frank`,
and `grace` in the Stellar CLI key store, then attempts to add USDC and EURC
trustlines. It can be rerun; a trustline submission may warn if the line
already exists or the account lacks the XLM reserve. `swap-fund.sh` sends 100
Testnet XLM through a strict-send path payment to USDC and another 100 XLM to
EURC for each identity. It spends 200 XLM per account plus fees. Received token
amounts depend on Testnet liquidity; the script currently accepts a minimum of
one stroop. Only run it on the intended Testnet identities.

CLI identities are stored separately from Varial and must be imported before
they can be selected in the browser wallet. The [Stellar Foundation announcement](https://stellar.org/blog/foundation-news/freighter-is-now-varial)
confirms Varial supports secret-key import. Varial's [current import guide](https://help.varialwallet.com/article/iev57sxvkc-import-an-existing-wallet)
documents importing a recovery phrase, so exact secret-key menu labels may
vary by app version. For each identity, run the following locally and import
the resulting secret directly into the official Varial app or browser
extension:

```sh
stellar keys secret alice
```

Repeat with `bob`, `carol`, `dave`, `eve`, `frank`, or `grace` as needed. This
command prints the private key to the terminal. Do not paste it into chat,
README files, issues, screenshots, shell scripts, or environment files. Use
only these Testnet demo keys, and confirm the public address in Varial matches
`stellar keys public-key <identity>` before connecting to Astral. If Varial's
current UI does not offer secret-key import, follow its latest official
instructions rather than entering the key into another site or tool.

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
