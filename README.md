# astral

A member-governed Stellar treasury with a Vite frontend built on Stellar Testnet.

## Requirements

- Rust 1.84 or newer and the `wasm32v1-none` target:
  `rustup target add wasm32v1-none`
- Stellar CLI
- Node.js 22.23.4 or newer and pnpm

## Build and test the contract

From the repository root:

```sh
cd contracts
stellar contract build
cargo test
```

To build or test only the treasury contract, from the repository root:

```sh
cd contracts
stellar contract build --package astral-treasury
cargo test -p astral-treasury
```

The `astral-treasury` contract uses the vault threshold for withdrawal and
recurring automation proposals. An automation becomes an executable grant only
after enough distinct members approve it. Once due, any account can call
`execute_automation`; the contract enforces cadence, withdrawal policy, and its
finite budget. `astral-treasury-factory` creates vaults from a fixed uploaded
treasury WASM hash. The current Testnet factory is
`CDZNK27PZK7CJDJCMRPX3DPZQINIBJ7NNUGC4GLRYT6PZU7LBPK4NWMH`, configured with
WASM hash
`d054b6b597324fb6b316a9be01852b6d18a531c86ab600ca84bbb6a526d88797`.
The factory requires its creator to be a vault member; the vault constructor
rejects empty or duplicate member sets and invalid thresholds.

## Set up Testnet test wallets and trustlines

Run `accounts.sh` to generate and Friendbot-fund the local `stellar keys`
identities (`alice`, `bob`, `carol`, `dave`, `eve`, `frank`, `grace`) on Testnet
and attach `USDC` (`GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`)
and `EURC` (`GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO`)
trustlines via `stellar tx new change-trust --build-only`, `stellar tx sign`,
and `stellar tx send`:

```sh
./accounts.sh
```

Accounts that already have a trustline or lack XLM reserve will log a warning
and continue rather than aborting the batch.

## Run the frontend

The Vite app and generated TypeScript contract bindings are in
[`frontend/`](./frontend). Configure `VITE_TREASURY_FACTORY_ID` and the API
URL in `frontend/.env.local` (see
[`frontend/.env.example`](./frontend/.env.example)). The UI creates vaults
through the factory and loads registered vault metadata from the backend.

```sh
cd frontend
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). See the
[frontend README](./frontend/README.md) for details.

## Run the backend

Set up the Supabase URL, publishable key, server-only secret key, deployed
Testnet factory settings, and `AUTOMATION_KEEPER_IDENTITY` in `backend/.env` using
[`backend/.env.example`](./backend/.env.example). Apply the Supabase migrations
as described in [`backend/README.md`](./backend/README.md), then start the API:

```sh
cd backend
pnpm install
pnpm dev
```

See the [backend README](./backend/README.md) for Supabase configuration and
API details. The keeper identity must exist in the server's Stellar CLI key
store and hold enough XLM for transaction fees. The backend checks registered
vaults for due on-chain grants every 15 seconds.

To check or build the frontend, run these from `frontend/`:

```sh
pnpm typecheck
pnpm lint
pnpm build
```
