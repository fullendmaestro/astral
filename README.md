# astral

A Soroban Hello World contract with a Vite frontend that calls the deployed
contract on Stellar Testnet.

## Requirements

- Rust 1.84 or newer and the `wasm32v1-none` target:
  `rustup target add wasm32v1-none`
- Stellar CLI
- Node.js 22.23.4 or newer and pnpm

## Build and test the contract

From the repository root:

```sh
stellar contract build
cargo test
```

To build or test only the Hello World contract:

```sh
stellar contract build --package hello-world
cargo test -p hello-world
```

## Run the frontend

The Vite app and its generated TypeScript contract bindings are in
[`frontend/`](./frontend). The app calls `hello({ to: "Devs!" })` on Testnet
and displays the returned greeting.

```sh
cd frontend
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173). The app needs network
access to Stellar Testnet and a deployed contract matching the ID in the
generated bindings. See the [frontend README](./frontend/README.md) for details.

To check or build the frontend, run these from `frontend/`:

```sh
pnpm typecheck
pnpm lint
pnpm build
```
