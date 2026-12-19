import { Client, networks } from "@astral/hello-world-contract"
import { connection } from "next/server"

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
    <main className="flex min-h-svh items-center justify-center p-6">
      <h1 className="text-4xl font-semibold">{greeting}</h1>
    </main>
  )
}
