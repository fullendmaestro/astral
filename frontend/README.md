# Astral frontend

React, TypeScript, Vite, and shadcn/ui frontend for the Astral Treasury
Soroban contract. Includes Vault overview, `/vault/deposit`, and
`/vault/withdraw` pages integrated with `@astral/treasury-contract` and
Stellar Wallets Kit.

## Environment

Copy `.env.example` to `.env.local` and set your deployed treasury contract ID:

```sh
cp .env.example .env.local
```

## Run locally

From this directory, install dependencies and start the development server:

```sh
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Contract bindings

The generated npm package is in `packages/treasury`. Build the contract from
`contracts/` with `stellar contract build --package astral-treasury`, then run
this command from `frontend/` to regenerate it from the built WASM artifact:

```sh
npx @stellar/stellar-sdk generate \
  --wasm ../contracts/target/wasm32v1-none/release/astral_treasury.wasm \
  --output-dir packages/treasury \
  --contract-name Client \
  --overwrite
```

The package is built before `pnpm dev`, `pnpm build`, and `pnpm typecheck`.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm build
```
