# Repository instructions

## Project layout

- `contracts/` contains the Soroban smart contract workspace. Follow
  `contracts/AGENTS.md` for its build, test, and deployment guidance.
- `frontend/` contains the Vite/React application and generated TypeScript
  contract clients. Its package scripts include `pnpm dev`, `pnpm typecheck`,
  `pnpm lint`, and `pnpm build`.
- `backend/` contains the API and Supabase registry integration. See
  `backend/README.md` for setup and migration instructions.
- `accounts.sh` generates and funds the Stellar CLI identities `alice`, `bob`,
  `carol`, `dave`, `eve`, `frank`, and `grace` on Testnet and attempts to set up
  USDC and EURC trustlines for each.

## Stellar CLI identities

- Use `alice` as the source identity for deploying contracts and other
  deployment or administration transactions on Testnet.
- Use `bob`, `carol`, `dave`, `eve`, `frank`, and `grace` as member identities
  for on-chain testing, such as creating test vaults and exercising proposal,
  approval, and authorization flows. Do not use Alice as a test member unless
  the scenario specifically tests the deployer or creator.
- Run `./accounts.sh` before relying on these local identities. It creates and
  funds them with Stellar CLI and sets up the configured asset trustlines; a
  failed trustline send can mean the trustline already exists or the account
  lacks enough XLM reserve.
- Specify `--network testnet` and use the matching identity consistently as
  `--source-account` and signer. For example, contract deployment uses
  `--source-account alice`; member actions use the relevant member identity.
- Keep secret keys in the local Stellar CLI key store. Never print, copy into
  repository files, or commit secret key material.

## General guidance

- Keep changes within the relevant part of the workspace and follow its
  existing conventions.
- Treat `.env` files and credentials as sensitive. Use the checked-in
  `.env.example` files as configuration templates; do not expose secret values
  in output or commit them.
- Do not change deployed contract identifiers, network settings, or token
  addresses unless the task specifically calls for it.
- When changing a component, use that component's documented commands to build,
  typecheck, lint, or test as appropriate to the task.
