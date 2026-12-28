import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router-dom"
import {
  useAddress,
  useKitActions,
  useKitModals,
} from "@stellar-wallets-kit/react"
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  LoaderCircle,
  Wallet,
} from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  SummaryRow,
  VaultTransferShell,
} from "@/components/vault-transfer-shell"
import {
  createTreasuryClient,
  fetchTokenBalance,
  formatAddress,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
  parseTokenAmount,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type Phase = "idle" | "simulating" | "signing" | "confirming" | "success"

export function VaultDepositPage() {
  const { contractId = "" } = useParams()
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()
  const config = useMemo(() => getTreasuryConfig(), [])

  const [vaultResult, setVaultResult] = useState<{
    contractId: string
    vault?: VaultRecord
    error?: string
  } | null>(null)
  const [assetId, setAssetId] = useState(config.assets[0]?.contractId ?? "")
  const [amount, setAmount] = useState("")
  const [balanceResult, setBalanceResult] = useState<{
    key: string
    value: bigint | null
    error: string | null
  } | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [reviewOpen, setReviewOpen] = useState(false)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selectedAsset =
    config.assets.find((asset) => asset.contractId === assetId) ??
    config.assets[0]
  const parsedAmount = useMemo(
    () => parseTokenAmount(amount, selectedAsset?.decimals),
    [amount, selectedAsset?.decimals]
  )
  const activeVaultResult =
    vaultResult?.contractId === contractId ? vaultResult : null
  const vault = activeVaultResult?.vault ?? null
  const vaultLoading = activeVaultResult === null
  const vaultError = activeVaultResult?.error ?? null
  const balanceKey =
    address && selectedAsset ? `${address}:${selectedAsset.contractId}` : ""
  const walletBalance =
    balanceKey && balanceResult?.key === balanceKey ? balanceResult.value : null
  const balanceError =
    balanceKey && balanceResult?.key === balanceKey ? balanceResult.error : null
  const balanceLoading =
    Boolean(balanceKey) && balanceResult?.key !== balanceKey
  const busy = phase !== "idle" && phase !== "success"

  useEffect(() => {
    const controller = new AbortController()
    fetchVaultRegistry(controller.signal)
      .then((vaults) => {
        const record = vaults.find((item) => item.contract_id === contractId)
        if (!record)
          throw new Error("This vault is not in the Astral registry.")
        setVaultResult({ contractId, vault: record })
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setVaultResult({
            contractId,
            error:
              loadError instanceof Error
                ? loadError.message
                : "Unable to load vault.",
          })
        }
      })
    return () => controller.abort()
  }, [contractId])

  useEffect(() => {
    if (!balanceKey || !address || !selectedAsset) return
    let cancelled = false
    fetchTokenBalance(selectedAsset.contractId, address)
      .then((balance) => {
        if (!cancelled) {
          setBalanceResult({ key: balanceKey, value: balance, error: null })
        }
      })
      .catch((balanceLoadError) => {
        if (!cancelled) {
          setBalanceResult({
            key: balanceKey,
            value: null,
            error:
              balanceLoadError instanceof Error
                ? balanceLoadError.message
                : `Unable to load ${selectedAsset.code} wallet balance.`,
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [address, balanceKey, selectedAsset])

  function validate(): string | null {
    if (!vault) return "Select a registered vault before depositing."
    if (!address) return "Connect your Stellar wallet before depositing."
    if (!selectedAsset) return "No supported asset is configured."
    if (!parsedAmount)
      return "Enter a positive amount with up to 7 decimal places."
    if (walletBalance !== null && parsedAmount > walletBalance) {
      return `Amount exceeds your wallet balance of ${formatTokenAmount(walletBalance)} ${selectedAsset.code}.`
    }
    return null
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    setReviewOpen(true)
  }

  async function submit() {
    setError(null)
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    if (!address || !vault || !selectedAsset || !parsedAmount) return

    setPhase("simulating")
    try {
      const client = createTreasuryClient({
        contractId: vault.contract_id,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.deposit({
        token: selectedAsset.contractId,
        from: address,
        amount: parsedAmount,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }

      setPhase("signing")
      const sent = await transaction.signAndSend()
      if (sent.sendTransactionResponse?.hash) {
        setTxHash(sent.sendTransactionResponse.hash)
      }
      setPhase("confirming")
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      setPhase("success")
      setReviewOpen(false)
      setAmount("")
    } catch (caught) {
      setError(formatTreasuryError(caught))
      setPhase("idle")
    }
  }

  const balanceLabel = !address
    ? "Connect a wallet to see your balance."
    : balanceLoading
      ? "Loading wallet balance..."
      : balanceError
        ? balanceError
        : walletBalance !== null
          ? `Available: ${formatTokenAmount(walletBalance)} ${selectedAsset?.code}`
          : "Wallet balance unavailable."

  if (vaultLoading) {
    return (
      <VaultTransferShell
        title="Deposit to Vault"
        subtitle="Loading vault details..."
      >
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" /> Loading vault...
        </div>
      </VaultTransferShell>
    )
  }

  if (vaultError || !vault) {
    return (
      <VaultTransferShell
        title="Deposit to Vault"
        subtitle="Vault not available."
      >
        <div className="space-y-4">
          <p role="alert" className="text-sm text-destructive">
            {vaultError ?? "Vault not found."}
          </p>
          <Button variant="outline" render={<Link to="/vault" />}>
            Back to vaults
          </Button>
        </div>
      </VaultTransferShell>
    )
  }

  return (
    <VaultTransferShell
      title="Deposit to Vault"
      subtitle={`Add assets to ${vault.name}.`}
      backTo={`/vaults/${vault.contract_id}`}
      backLabel="Back to vault details"
    >
      {phase === "success" ? (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg bg-success-container p-4 text-on-success-container">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Deposit confirmed</p>
              <p className="mt-1 text-sm">
                Funds were transferred to the vault contract.
              </p>
            </div>
          </div>
          {txHash && (
            <a
              href={getExplorerTxUrl(txHash)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-lg border p-3 text-sm hover:bg-muted"
            >
              <span className="font-mono">{formatAddress(txHash, 8, 8)}</span>
              <span className="inline-flex items-center gap-1">
                Explorer <ExternalLink className="size-3.5" />
              </span>
            </a>
          )}
          <Button
            className="w-full"
            render={<Link to={`/vaults/${vault.contract_id}`} />}
          >
            Return to vault
          </Button>
        </div>
      ) : (
        <>
          <form onSubmit={review} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="deposit-asset">Asset</Label>
              <Select
                value={assetId}
                onValueChange={(value) => value && setAssetId(value)}
              >
                <SelectTrigger id="deposit-asset" className="w-full">
                  {selectedAsset && <AssetIcon code={selectedAsset.code} />}
                  <SelectValue>{selectedAsset?.code}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {config.assets.map((asset: VaultAsset) => (
                    <SelectItem key={asset.contractId} value={asset.contractId}>
                      {asset.code} — {asset.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deposit-amount">Amount</Label>
              <div className="relative">
                <Input
                  id="deposit-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="pr-24 tabular-nums"
                  disabled={busy}
                />
                <div className="absolute inset-y-0 right-3 flex items-center gap-2">
                  {walletBalance !== null && walletBalance > 0n && (
                    <button
                      type="button"
                      className="text-xs font-semibold text-primary"
                      onClick={() =>
                        setAmount(
                          formatTokenAmount(
                            walletBalance,
                            selectedAsset.decimals
                          )
                        )
                      }
                    >
                      MAX
                    </button>
                  )}
                  <span className="text-xs font-semibold">
                    {selectedAsset.code}
                  </span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{balanceLabel}</p>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm leading-none font-medium">
                Destination Vault
              </p>
              <div className="flex h-9 items-center justify-between gap-3 rounded-lg border border-border bg-muted/70 px-3 text-xs">
                <span className="truncate font-mono">
                  {formatAddress(vault.contract_id, 8, 8)} · {vault.name}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg bg-info-container px-3 py-2.5 text-xs leading-relaxed text-on-info-container">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Approve the token transfer in your Stellar wallet. Non-native
                assets require a trustline.
              </span>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <h2 className="text-xs font-semibold">Transaction Summary</h2>
              <div className="space-y-1.5">
                <SummaryRow label="Asset" value={selectedAsset?.code ?? "—"} />
                <SummaryRow
                  label="Amount"
                  value={
                    parsedAmount && selectedAsset
                      ? `${formatTokenAmount(parsedAmount, selectedAsset.decimals)} ${selectedAsset.code}`
                      : "—"
                  }
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-xs text-on-error-container"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!address ? (
              <Button
                type="button"
                size="lg"
                className="h-11 w-full rounded-lg text-sm font-semibold"
                onClick={() => void authModal().catch(() => {})}
              >
                <Wallet className="mr-2 size-4" />
                Connect wallet
              </Button>
            ) : (
              <Button
                type="submit"
                size="lg"
                className="h-11 w-full rounded-lg text-sm font-semibold"
                disabled={!parsedAmount || !selectedAsset}
              >
                Review Deposit
              </Button>
            )}
          </form>
          <Dialog
            open={reviewOpen}
            onOpenChange={(open) => {
              if (!busy) setReviewOpen(open)
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Review Deposit</DialogTitle>
                <DialogDescription>
                  Confirm the deposit details before authorizing it in your
                  Stellar wallet.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
                <SummaryRow label="Vault" value={vault.name} />
                <SummaryRow
                  label="Destination"
                  value={formatAddress(vault.contract_id, 8, 8)}
                  mono
                />
                <SummaryRow label="Asset" value={selectedAsset?.code ?? "—"} />
                <SummaryRow
                  label="Amount"
                  value={
                    parsedAmount && selectedAsset
                      ? `${formatTokenAmount(parsedAmount, selectedAsset.decimals)} ${selectedAsset.code}`
                      : "—"
                  }
                />
              </div>
              {error && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setReviewOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void submit()}
                >
                  {busy && <LoaderCircle className="size-4 animate-spin" />}
                  {phase === "simulating"
                    ? "Simulating..."
                    : phase === "signing"
                      ? "Waiting for wallet..."
                      : phase === "confirming"
                        ? "Confirming deposit..."
                        : "Confirm Deposit"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </VaultTransferShell>
  )
}

export default VaultDepositPage
