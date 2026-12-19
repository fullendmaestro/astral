# Hello World contract bindings

Generated TypeScript bindings for the Hello World Soroban contract. The Next.js
app imports this workspace package to simulate `hello` calls on Stellar testnet.

The package is built by the `dev`, `build`, and `typecheck` scripts in the
`web` app. To regenerate it after changing the deployed contract:

```sh
npx @stellar/stellar-sdk generate \
  --network testnet \
  --contract-id "$(stellar contract alias show hello_world --network testnet)" \
  --output-dir packages/hello_world
```

Run the command from the `web` directory after the relevant `hello_world`
contract alias is available in the Stellar CLI.
