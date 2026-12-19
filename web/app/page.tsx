import { Client, networks } from "@astral/hello-world-contract"
import { connection } from "next/server"

import { WalletConnection } from "@/components/wallet-connection"

export default async function Page() {
  await connection()

  const contract = new Client({
    contractId: networks.testnet.contractId,
    networkPassphrase: networks.testnet.networkPassphrase,
    rpcUrl: "https://soroban-testnet.stellar.org:443",
  })
  const { result } = await contract.hello({ to: "Devs!" })
  const greeting = result.join(" ")

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-8 p-6">
      <div className="text-center">
        <h1 className="text-4xl font-semibold">{greeting}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Connect a Stellar wallet to get started.
        </p>
      </div>
      <WalletConnection />
    </main>
  )
}