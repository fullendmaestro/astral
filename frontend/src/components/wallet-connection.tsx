import { parseError } from "@stellar-wallets-kit/kit"
import {
  KitConnectButton,
  useAddress,
  useKitActions,
  useKitState,
} from "@stellar-wallets-kit/react"
import { memo, useCallback, useEffect, useState } from "react"

import { Button } from "@/components/ui/button"

const KitWalletButton = memo(function KitWalletButton({
  onError,
}: {
  onError: (error: unknown) => void
}) {
  return <KitConnectButton onError={onError} />
})

export function WalletConnection() {
  const address = useAddress()
  const { modules, allowedWallets, selectedNetwork } = useKitState()
  const { disconnect } = useKitActions()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    console.log("[wallet-kit] state", {
      modules: modules.map(({ productId }) => productId),
      supportedWallets: allowedWallets.map(({ id, isAvailable }) => ({
        id,
        isAvailable,
      })),
      selectedNetwork,
    })
  }, [modules, allowedWallets, selectedNetwork])

  const handleKitError = useCallback((caught: unknown) => {
    const parsed = parseError(caught)
    console.error("[wallet-kit] connection failed", parsed)
    setError(parsed.message)
  }, [])

  const handleDisconnect = async () => {
    setBusy(true)
    setError("")

    try {
      await disconnect()
    } catch (caught) {
      const parsed = parseError(caught)
      console.error("[wallet-kit] disconnect failed", parsed)
      setError(parsed.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {modules.length > 0 ? (
        <KitWalletButton onError={handleKitError} />
      ) : (
        <Button type="button" disabled>
          Setting up wallets...
        </Button>
      )}
      {address && (
        <>
          <p className="text-sm text-muted-foreground">
            Connected to Stellar Testnet: {address.slice(0, 5)}…
            {address.slice(-5)}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void handleDisconnect()}
          >
            {busy ? "Disconnecting..." : "Disconnect"}
          </Button>
        </>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
