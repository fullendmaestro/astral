# @astral/hello-world-contract

Generated TypeScript bindings for the Astral Hello World Soroban contract on
Stellar Testnet.

## Build

```sh
npm run build
```

## Usage

```typescript
import { Client, networks } from "@astral/hello-world-contract";

const client = new Client({
  contractId: networks.testnet.contractId,
  rpcUrl: "https://soroban-testnet.stellar.org:443",
  networkPassphrase: networks.testnet.networkPassphrase,
});

const { result } = await client.hello({ to: "Devs!" });
```

Regenerate the bindings from the frontend workspace with:

```sh
npx @stellar/stellar-sdk generate \
  --network testnet \
  --contract-id "$(stellar contract alias show hello_world --network testnet)" \
  --output-dir packages/hello_world
```

## Generated Files

- `src/index.ts` - Entry point exporting the generated `Client` and network ID
- `src/client.ts` - Typed contract client implementation
- `tsconfig.json` - TypeScript build configuration
- `package.json` - NPM package metadata
