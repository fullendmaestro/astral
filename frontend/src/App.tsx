import { Client, networks } from "@astral/hello-world-contract"
import { useEffect, useState } from "react"

import { Navbar } from "@/components/navbar"
import { WalletConnection } from "@/components/wallet-connection"

const contract = new Client({
  contractId: networks.testnet.contractId,
  networkPassphrase: networks.testnet.networkPassphrase,
  rpcUrl: "https://soroban-testnet.stellar.org:443",
})

export function App() {
  const [greeting, setGreeting] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function loadGreeting() {
      try {
        const { result } = await contract.hello({ to: "Devs!" })
        if (!cancelled) {
          setGreeting(result.join(" "))
        }
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "The contract request failed."
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadGreeting()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div id="top" className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col items-center justify-center gap-8 px-4 pt-6 pb-10 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-4xl font-semibold">
            {greeting || "Stellar Hello World"}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
            {loading
              ? "Calling the Hello World contract on Testnet..."
              : "Connect a Stellar wallet to get started."}
          </p>
          {error && (
            <p className="mt-3 text-sm text-destructive" role="alert">
              Could not load the contract greeting: {error}
            </p>
          )}
        </div>
        <WalletConnection />
      </main>
    </div>
  )
}

export default App
