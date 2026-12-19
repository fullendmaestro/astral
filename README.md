# Astral

Astral is an on-chain Stellar treasury. Phase 1 provides permissionless
deposits, owner-authorized withdrawals, live USDC balances, and recent
transaction history through a Soroban contract and Next.js dashboard.

## Contract

The treasury contract is in [`contracts/treasury`](./contracts/treasury).
Its constructor initializes the owner. Deposits use the SEP-41 token
interface and are open to any wallet; withdrawals require the stored owner
address on-chain. Deposit and withdrawal events are emitted for indexing.

Build and test from the repository root:

```sh
stellar contract build
cargo test
```

## Testnet deployment

The Phase 1 contract is deployed on Stellar Testnet:

- Contract: [`CDO34WQEITVUQ42YEDSE5C45LOJTVJA2PX6DBN4WDJSLY37N3HKZLXLY`](https://stellar.expert/explorer/testnet/contract/CDO34WQEITVUQ42YEDSE5C45LOJTVJA2PX6DBN4WDJSLY37N3HKZLXLY)
- Owner: `GCVG27MFI2T7K6JXF3BFUYAXCIOQTUU2P5COU5GRZLDKH2NH45W7SDVE`
- Wasm SHA-256: `7deb03faa57c9412f17f8136fbbecf089850dc6db97d14559bb6482a2b949109`

Deploy another instance with the intended owner wallet address:

```sh
stellar contract deploy \
  --wasm target/wasm32v1-none/release/astral_treasury.wasm \
  --source-account <identity> \
  --network testnet \
  -- \
  --owner <testnet-owner-address>
```

The dashboard defaults to the current contract ID. To switch deployments,
set `NEXT_PUBLIC_TREASURY_CONTRACT_ID` in `web/.env.local`. The owner must use
Freighter configured for Testnet to make withdrawals. Testnet resets
periodically; redeploy after a reset and update the app's contract ID.

## Frontend

The dashboard in [`web/`](./web) provides `/dashboard`,
`/dashboard/deposit`, `/dashboard/withdraw`, and
`/dashboard/transactions`.

```sh
cd web
cp .env.example .env.local
# Set NEXT_PUBLIC_TREASURY_CONTRACT_ID in .env.local
pnpm install
pnpm dev
```

The default asset is Circle's USDC on Stellar Testnet. A wallet needs its
USDC trustline to deposit or receive withdrawals. Contract event history is
read from Stellar RPC and is subject to the provider's retention window.
