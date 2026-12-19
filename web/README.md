# Astral Treasury

The Next.js dashboard for the Astral Phase 1 treasury. Stellar Wallets Kit
connects supported wallets to Stellar Testnet. The app reads the treasury
balance and recent contract events, and submits USDC deposits and
owner-authorized withdrawals.

## Configure

The app is preconfigured for the Phase 1 Testnet deployment. Copy `.env.example`
to `.env.local` only if you want to override the contract ID:

```sh
cp .env.example .env.local
```

The app is configured for Circle's Stellar Testnet USDC asset and contract.
To use another treasury deployment, change `NEXT_PUBLIC_TREASURY_CONTRACT_ID`.
To use another token, update the token details in `lib/stellar.ts`.

## Run and validate

```sh
pnpm install
pnpm dev
```

From this directory, the available checks are:

```sh
pnpm typecheck
pnpm lint
pnpm build
```

The `/dashboard` routes include the overview, deposit, withdrawal, and
transaction history screens. Contract events are read through Stellar RPC;
event history is limited by the provider's retention window (typically about
seven days).
