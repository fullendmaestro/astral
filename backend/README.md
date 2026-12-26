# Astral backend

TypeScript/Express API and server-side Supabase client for the on-chain vault
registry. Vault registration is accepted only after the API verifies the
factory event, transaction result, and deployed member set and threshold.

## Configure Supabase

1. Create a Supabase project in the Supabase dashboard.
2. In the project's API settings, copy its Project URL, publishable key, and
   server-only secret key.
3. From `backend/`, create a local env file and fill in those values. Set
   `STELLAR_NETWORK`, `STELLAR_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, and
   `TREASURY_FACTORY_ID` to match the deployed factory:

   ```sh
   cp .env.example .env
   ```

`SUPABASE_PUBLISHABLE_KEY` is used for registry reads;
`SUPABASE_SECRET_KEY` is used only by this API for verified inserts. Never put
the secret key in the frontend or commit `.env`.

## Apply the registry migration

The vault registry and recurring intent schemas with public-read-only RLS are
in `supabase/migrations/`. Link this directory to the Supabase project and
apply both migrations using the Supabase CLI and the project's database
password:

```sh
pnpm dlx supabase link --project-ref <project-ref>
pnpm dlx supabase db push
```

The migration must be applied before the vault registry endpoint can serve
vault records.

## Run locally

From `backend/`:

```sh
pnpm install
pnpm dev
```

The API listens on `http://localhost:3000` by default. `GET /api/health`
returns `{ "status": "ok" }`. Set `FRONTEND_ORIGIN` if the frontend is served
from a different origin; `PORT` can override the API port. `GET /api/vaults`
lists registered vaults and `POST /api/vaults` verifies and registers a
factory-created vault.

`GET /api/vaults/:contractId/policy` reads the vault's live on-chain maximum
withdrawal amount. A member changes that policy by submitting the contract's
`set_max_withdrawal_amount` method with their wallet; the API does not sign
policy transactions.

## Recurring withdrawal automations

Set a private `AUTOMATION_API_KEY` in the backend environment. `POST
/api/automations` requires the matching `x-automation-api-key` header and
accepts `contractId`, `name`, `token`, `recipient`, integer-string `amount`,
`intervalSeconds` (one minute through one year; one-minute cadence is intended
for Testnet testing), `nextRunAt` (ISO timestamp), and
`createdBy`. The API checks that the registered vault exists and `createdBy` is
an on-chain member. `GET /api/automations/due` uses the same header and returns
enabled intents whose `next_run_at` has arrived.

After handling a due item, `POST /api/automations/:id/advance` with
`{"nextRunAt":"<future ISO timestamp>"}` moves its next run forward. This
requires the same API key and only updates enabled records on the configured
network.

The database endpoint remains a scheduling and display registry; it does not
authorize or execute transfers. Autonomous transfers must first be authorized
on-chain by a vault member through `create_automation`, which fixes the token,
recipient, amount per run, interval, and finite total budget. The member signs
that transaction with their wallet. The contract enforces the existing
per-withdrawal cap and will not transfer beyond the remaining budget.

At each due time, any keeper can submit `execute_automation(automation_id)`.
The keeper does not need vault-member authorization because the contract
checks the member-approved grant and timing itself. An automation stops when
its budget is exhausted, and its creator can call `cancel_automation` at any
time. A cron or keeper service is still needed to submit the due transactions;
Soroban contracts cannot wake themselves up when wall-clock time passes. Keep
the API key private and rotate it through the deployment environment.

Build the TypeScript backend with `pnpm build`; use `pnpm start` to run the
compiled server.
