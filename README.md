# astral

A Soroban treasury contract with a Vite frontend built on Stellar Testnet.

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

## Run the frontend

The Vite app and its generated TypeScript contract bindings are in
[`frontend/`](./frontend). Configure `VITE_TREASURY_CONTRACT_ID` in
`frontend/.env.local` (see [`frontend/.env.example`](./frontend/.env.example))
to connect the Vault deposit and withdraw pages to a deployed treasury contract.

```sh
cd frontend
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). See the
[frontend README](./frontend/README.md) for details.

## Run the backend

Set up the Supabase project URL and publishable key in `backend/.env` using
[`backend/.env.example`](./backend/.env.example), then start the API:

```sh
cd backend
pnpm install
pnpm dev
```

See the [backend README](./backend/README.md) for Supabase configuration and
API details. No database tables or migrations are included yet.

To check or build the frontend, run these from `frontend/`:

```sh
pnpm typecheck
pnpm lint
pnpm build
```
