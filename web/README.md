# Hello World frontend

This Next.js app calls the `hello` function on the Hello World Soroban contract
on Stellar testnet and renders the returned greeting.

## Run locally

From this directory, install dependencies and start the development server:

```sh
pnpm install
pnpm dev
```

The app renders the result of `hello({ to: "Devs!" })` at
[http://localhost:3000](http://localhost:3000). The generated TypeScript contract
bindings are in `packages/hello_world`; the dev and build scripts build them
before starting Next.js.

The contract client is configured for testnet in `app/page.tsx` using the
generated binding's `networks.testnet` values.
