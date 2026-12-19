# astral

A Soroban Hello World contract with a Next.js frontend that calls the deployed
contract on Stellar testnet.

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

The Next.js app and its generated TypeScript contract bindings are in [`web/`](./web).
The app calls `hello({ to: "Devs!" })` on testnet and displays the returned
greeting.

```sh
cd web
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The app needs network access
to Stellar testnet and a deployed contract matching the testnet ID in the
generated bindings. See the [frontend README](./web/README.md) for details.

To check or build the frontend, run these from `web/`:

```sh
pnpm typecheck
pnpm lint
pnpm build
```