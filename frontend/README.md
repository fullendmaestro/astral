# Astral frontend

React, TypeScript, Vite, and shadcn/ui frontend for Astral's member-governed
treasury contracts. It includes a vault registry, vault creation and details,
asset deposits, withdrawal proposals, and member approvals.

## Environment

Copy `.env.example` to `.env.local` and configure the API, network, factory,
and token addresses:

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

Generated npm packages are in `packages/treasury` and
`packages/treasury-factory`. Build both contracts from `contracts/` with
`stellar contract build`, then run these commands from `frontend/` to regenerate
the bindings from the built WASM artifacts:

```sh
npx @stellar/stellar-sdk generate \
  --wasm ../contracts/target/wasm32v1-none/release/astral_treasury.wasm \
  --output-dir packages/treasury \
  --contract-name Client \
  --overwrite

npx @stellar/stellar-sdk generate \
  --wasm ../contracts/target/wasm32v1-none/release/astral_treasury_factory.wasm \
  --output-dir packages/treasury-factory \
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
