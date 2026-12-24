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

The schema and public-read-only RLS policy are in
`supabase/migrations/20261224000000_create_vault_registry.sql`. Link this
directory to the Supabase project and apply the migration using the Supabase
CLI and the project's database password:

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

Build the TypeScript backend with `pnpm build`; use `pnpm start` to run the
compiled server.
