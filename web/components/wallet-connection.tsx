"use client"

import { parseError } from "@stellar-wallets-kit/kit"
import {
  KitConnectButton,
  useAddress,
  useKitActions,
  useKitModals,
  useKitState,
} from "@stellar-wallets-kit/react"
import { memo, useCallback, useState } from "react"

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
  const { modules } = useKitState()
  const { disconnect } = useKitActions()
  const { authModal } = useKitModals()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const handleKitError = useCallback(
    (caught: unknown) => setError(parseError(caught).message),
    []
  )

  const handleConnect = async () => {
    setBusy(true)
    setError("")

    try {
      await authModal()
    } catch (caught) {
      setError(parseError(caught).message)
    } finally {
      setBusy(false)
    }
  }

  const handleDisconnect = async () => {
    setBusy(true)
    setError("")

    try {
      await disconnect()
    } catch (caught) {
      setError(parseError(caught).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {modules.length > 0 ? (
        <KitWalletButton onError={handleKitError} />
      ) : (
        <Button
          type="button"
          disabled={busy}
          onClick={() => void handleConnect()}
        >
          {busy ? "Opening wallet picker..." : "Connect wallet"}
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