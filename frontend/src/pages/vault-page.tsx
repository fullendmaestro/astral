import { Client, networks } from "@astral/hello-world-contract"
import { useEffect, useState } from "react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { WalletConnection } from "@/components/wallet-connection"

const contract = new Client({
  contractId: networks.testnet.contractId,
  networkPassphrase: networks.testnet.networkPassphrase,
  rpcUrl: "https://soroban-testnet.stellar.org:443",
})

export function VaultPage() {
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
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {/* <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Total Treasury Balance
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              124,500 XLM
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Dummy balance</p>
          </CardContent>
        </Card>
        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Active Vaults
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              3
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Operations, Grants, Reserve
            </p>
          </CardContent>
        </Card>
        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Pending Allocations
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              2
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Awaiting quorum</p>
          </CardContent>
        </Card> */}

        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Total Treasury Balance
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              124,500 XLM
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Dummy balance</p>
          </CardContent>
        </Card>
        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Active Vaults
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              3
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Operations, Grants, Reserve
            </p>
          </CardContent>
        </Card>
        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Pending Allocations
            </CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              2
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Awaiting quorum</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center">
        <div>
          <h2 className="text-lg font-semibold">
            {greeting || "Stellar Hello World"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {loading
              ? "Calling the Hello World contract on Testnet..."
              : "Connect a Stellar wallet to get started."}
          </p>
          {error && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              Could not load the contract greeting: {error}
            </p>
          )}
        </div>
        <WalletConnection />
      </div>
    </section>
  )
}

export default VaultPage
