# Astral frontend

React, TypeScript, Vite, and shadcn/ui frontend for the Astral Hello World
Soroban contract. The app reads the contract greeting from Stellar Testnet and
provides a Stellar Wallets Kit connection button.

## Run locally

From this directory, install dependencies and start the development server:

```sh
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

## Contract bindings

The generated npm package is in `packages/hello_world`. Regenerate it from the
deployed Testnet contract alias with:

```sh
npx @stellar/stellar-sdk generate \
  --network testnet \
  --contract-id "$(stellar contract alias show hello_world --network testnet)" \
  --output-dir packages/hello_world
```

The package is built before `pnpm dev`, `pnpm build`, and `pnpm typecheck`.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm build
```
