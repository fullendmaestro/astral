import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowDownLeft, ArrowUpRight, Copy, Check } from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { WalletConnection } from "@/components/wallet-connection"
import {
  fetchTreasuryBalance,
  fetchTreasuryOwner,
  formatAddress,
  formatTokenAmount,
  getTreasuryConfig,
} from "@/lib/treasury"
import { cn } from "cn"

export function VaultPage() {
  const config = useMemo(() => getTreasuryConfig(), [])
  const [treasuryState, setTreasuryState] = useState<{
    contractId: string
    owner: string | null
    balances: Record<string, bigint>
    error: string | null
  }>({ contractId: "", owner: null, balances: {}, error: null })
  const [copied, setCopied] = useState(false)

  const loadedForContract =
    Boolean(config.contractId) && treasuryState.contractId === config.contractId
  const loading = Boolean(config.contractId) && !loadedForContract
  const owner = loadedForContract ? treasuryState.owner : null
  const balances = loadedForContract ? treasuryState.balances : {}
  const error = loadedForContract ? treasuryState.error : null

  useEffect(() => {
    if (!config.contractId) return

    let cancelled = false
    const activeContractId = config.contractId

    Promise.all([
      fetchTreasuryOwner(activeContractId),
      ...config.assets.map((asset) =>
        fetchTreasuryBalance(activeContractId, asset.contractId).then(
          (balance) => [asset.code, balance] as const
        )
      ),
    ])
      .then(([loadedOwner, ...assetBalances]) => {
        if (cancelled) return
        setTreasuryState({
          contractId: activeContractId,
          owner: loadedOwner,
          balances: Object.fromEntries(assetBalances),
          error: null,
        })
      })
      .catch((caught) => {
        if (cancelled) return
        setTreasuryState({
          contractId: activeContractId,
          owner: null,
          balances: {},
          error:
            caught instanceof Error
              ? caught.message
              : "Could not load treasury contract state.",
        })
      })

    return () => {
      cancelled = true
    }
  }, [config.contractId, config.assets])

  const handleCopyContract = async () => {
    if (!config.contractId) return
    try {
      await navigator.clipboard.writeText(config.contractId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable.
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-[-0.02em] text-foreground">
            Vault
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage balances, deposits, and withdrawals for your Astral treasury.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/vault/deposit"
            className={cn(buttonVariants({ variant: "default", size: "lg" }))}
          >
            <ArrowDownLeft className="size-4" />
            Deposit
          </Link>
          <Link
            to="/vault/withdraw"
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            <ArrowUpRight className="size-4" />
            Withdraw
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {config.assets.map((asset) => {
          const raw = balances[asset.code]
          return (
            <Card key={asset.code} className="gap-1">
              <CardHeader>
                <CardDescription className="flex items-center gap-2 text-xs font-medium">
                  <AssetIcon code={asset.code} className="size-4 text-[9px]" />
                  <span>{asset.code} Treasury Balance</span>
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {!config.isConfigured
                    ? "—"
                    : loading
                      ? "Loading…"
                      : raw !== undefined
                        ? `${formatTokenAmount(raw)} ${asset.code}`
                        : "—"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{asset.name}</p>
              </CardContent>
            </Card>
          )
        })}

        <Card className="gap-1">
          <CardHeader>
            <CardDescription className="text-xs font-medium">
              Treasury Owner
            </CardDescription>
            <CardTitle className="font-mono text-lg font-semibold">
              {!config.isConfigured
                ? "Unconfigured"
                : loading
                  ? "Loading…"
                  : owner
                    ? formatAddress(owner, 5, 5)
                    : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {config.isConfigured
                ? "Authorized withdrawal signer"
                : "Set VITE_TREASURY_CONTRACT_ID"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center">
        <div>
          <h2 className="text-lg font-semibold">Astral Treasury Contract</h2>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {config.isConfigured ? (
              <span className="inline-flex items-center gap-2">
                <span className="font-mono text-xs text-foreground">
                  {formatAddress(config.contractId, 8, 8)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyContract()}
                  aria-label={
                    copied ? "Contract ID copied" : "Copy contract ID"
                  }
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {copied ? (
                    <Check className="size-3.5 text-success" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                </button>
              </span>
            ) : (
              "Configure VITE_TREASURY_CONTRACT_ID in frontend/.env.local to connect to your deployed contract."
            )}
          </p>
          {error && (
            <p className="mt-2 text-sm text-destructive" role="alert">
              Could not load treasury state: {error}
            </p>
          )}
        </div>
        <WalletConnection />
      </div>
    </section>
  )
}

export default VaultPage
