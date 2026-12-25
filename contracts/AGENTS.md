# Agent instructions

This is the Stellar smart-contract workspace (Soroban). Each contract is a workspace member under this directory.

## Layout

- `Cargo.toml` — workspace root; contract crates inherit `soroban-sdk` from here
- `<name>/src/lib.rs` — contract implementation (`#![no_std]`)
- `<name>/src/test.rs` — host-side unit tests

## Build

From this directory:

```sh
stellar contract build
```

That compiles every `cdylib` member to WASM. Artifacts land in `target/wasm32v1-none/release/*.wasm`. Build one crate with `stellar contract build --package <name>`.

Do not substitute this with `cargo build --target wasm32v1-none`. `stellar contract build` applies the flags and metadata the network expects.

The `wasm32v1-none` Rust target must be installed (`rustup target add wasm32v1-none`). Rust 1.84 or newer is required for that target. Rust 1.82 and 1.83 cannot build contracts.

## Test

Host tests run with the normal Cargo test harness (not on-chain), from this directory:

```sh
cargo test
```

A single crate: `cargo test -p <name>`.

## Deploy and invoke

From this directory, on testnet, after a successful build:

```sh
stellar contract deploy \
  --wasm target/wasm32v1-none/release/<name>.wasm \
  --source-account alice \
  --network testnet \
  --alias <alias>

stellar contract invoke \
  --id <alias> \
  --network testnet \
  --source-account bob \
  -- hello --to world
```

Use `alice` for contract deployments and other deployment or administration
transactions. Use `bob`, `carol`, `dave`, `eve`, `frank`, and `grace` for member
actions during Testnet testing. Run `./accounts.sh` from the repository root to
generate and fund these identities and attempt to establish their USDC and
EURC trustlines.

The example invocation uses `bob` as its source identity; replace the function
and arguments with those exposed by the contract. `stellar contract invoke
--id <id> -- -h` prints the generated CLI for the deployed contract.

## Further reading

- https://developers.stellar.org/docs/build/smart-contracts/overview
- https://github.com/stellar/soroban-examples
