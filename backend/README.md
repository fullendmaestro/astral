# Astral backend

TypeScript/Express API and server-side Supabase client. The initial setup
deliberately does not create database tables or migrations.

## Configure Supabase

1. Create a Supabase project in the Supabase dashboard.
2. In the project's API settings, copy its Project URL and publishable key.
3. From `backend/`, create a local env file and fill in those values:

   ```sh
   cp .env.example .env
   ```

`SUPABASE_PUBLISHABLE_KEY` is used by this server-side client. Do not put
Supabase secret/service-role keys in the frontend or commit `.env`. Keep Row
Level Security enabled when tables are added later.

## Run locally

From `backend/`:

```sh
pnpm install
pnpm dev
```

The API listens on `http://localhost:3000` by default. `GET /api/health`
returns `{ "status": "ok" }`. Set `FRONTEND_ORIGIN` if the frontend is served
from a different origin; `PORT` can override the API port.

Build the TypeScript backend with `pnpm build`; use `pnpm start` to run the
compiled server.
