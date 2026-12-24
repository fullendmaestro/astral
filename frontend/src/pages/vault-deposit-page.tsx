import { useEffect, useMemo, useState, type FormEvent } from "react"
import {
  useAddress,
  useKitActions,
  useKitModals,
} from "@stellar-wallets-kit/react"
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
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
import { Separator } from "@/components/ui/separator"
import {
  SummaryRow,
  VaultTransferShell,
} from "@/components/vault-transfer-shell"
import {
  ALLOCATION_OPTIONS,
  STELLAR_DECIMALS,
  VAULT_OPTIONS,
  createTreasuryClient,
  fetchTokenBalance,
  formatAddress,
  formatInputDisplayAmount,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
  parseTokenAmount,
} from "@/lib/treasury"

type SubmitPhase = "idle" | "simulating" | "signing" | "submitted" | "success"

export function VaultDepositPage() {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()

  const config = useMemo(() => getTreasuryConfig(), [])

  const [selectedVaultId, setSelectedVaultId] = useState(VAULT_OPTIONS[0].id)
  const [selectedAllocationId, setSelectedAllocationId] = useState(
    ALLOCATION_OPTIONS[0].id
  )
  const [selectedAssetCode, setSelectedAssetCode] = useState<"USDC" | "XLM">(
    "USDC"
  )
  const [amountInput, setAmountInput] = useState("")
  const [balanceTick, setBalanceTick] = useState(0)
  const [balanceState, setBalanceState] = useState<{
    key: string
    value: bigint | null
    error: string | null
  }>({ key: "", value: null, error: null })

  const [copied, setCopied] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>("idle")
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)

  const selectedAsset =
    config.assets.find((asset) => asset.code === selectedAssetCode) ??
    config.assets[0]
  const selectedVault =
    VAULT_OPTIONS.find((vault) => vault.id === selectedVaultId) ??
    VAULT_OPTIONS[0]
  const selectedAllocation =
    ALLOCATION_OPTIONS.find((item) => item.id === selectedAllocationId) ??
    ALLOCATION_OPTIONS[0]

  const parsedAmount = useMemo(
    () => parseTokenAmount(amountInput, selectedAsset.decimals),
    [amountInput, selectedAsset.decimals]
  )
  const formattedSummaryAmount = useMemo(
    () => formatInputDisplayAmount(amountInput),
    [amountInput]
  )

  const balanceKey = address
    ? `${address}:${selectedAsset.contractId}:${balanceTick}`
    : ""
  const walletBalance =
    balanceKey && balanceState.key === balanceKey ? balanceState.value : null
  const balanceError =
    balanceKey && balanceState.key === balanceKey ? balanceState.error : null
  const balanceLoading = Boolean(balanceKey) && balanceState.key !== balanceKey

  useEffect(() => {
    if (!address || !balanceKey) return

    let cancelled = false

    fetchTokenBalance(selectedAsset.contractId, address)
      .then((balance) => {
        if (!cancelled) {
          setBalanceState({ key: balanceKey, value: balance, error: null })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBalanceState({
            key: balanceKey,
            value: null,
            error: `Unable to load ${selectedAsset.code} balance`,
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [address, balanceKey, selectedAsset.contractId, selectedAsset.code])

  const handleCopyDestination = async () => {
    if (!config.contractId) return
    try {
      await navigator.clipboard.writeText(config.contractId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard access unavailable.
    }
  }

  const handleMax = () => {
    if (walletBalance === null || walletBalance <= 0n) return
    const divisor = 10n ** BigInt(STELLAR_DECIMALS)
    const whole = walletBalance / divisor
    const fraction = (walletBalance % divisor)
      .toString()
      .padStart(STELLAR_DECIMALS, "0")
      .replace(/0+$/, "")
    setAmountInput(fraction ? `${whole}.${fraction}` : `${whole}`)
    setValidationError(null)
  }

  const validateBeforeReview = (): string | null => {
    if (config.hasInvalidContractId) {
      return "VITE_TREASURY_CONTRACT_ID is not a valid Soroban contract ID (expected C...)."
    }
    if (!config.isConfigured) {
      return "Set VITE_TREASURY_CONTRACT_ID in frontend/.env.local to connect to your deployed treasury contract."
    }
    if (!address) {
      return "Connect your Stellar wallet before reviewing a deposit."
    }
    if (!parsedAmount) {
      return "Enter a valid positive amount (up to 7 decimal places)."
    }
    if (walletBalance !== null && parsedAmount > walletBalance) {
      return `Amount exceeds your available wallet balance (${formatTokenAmount(walletBalance)} ${selectedAsset.code}).`
    }
    return null
  }

  const handleReviewSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const error = validateBeforeReview()
    setValidationError(error)
    if (error) return

    setSubmitError(null)
    setSubmitPhase("idle")
    setTxHash(null)
    setReviewOpen(true)
  }

  const handleConfirmDeposit = async () => {
    if (!address || !parsedAmount || !config.contractId) return

    setSubmitError(null)
    setSubmitPhase("simulating")

    try {
      const client = createTreasuryClient({
        contractId: config.contractId,
        publicKey: address,
        signTransaction,
      })

      const tx = await client.deposit({
        token: selectedAsset.contractId,
        from: address,
        amount: parsedAmount,
      })

      if (tx.result && tx.result.isErr()) {
        const contractErr = tx.result.unwrapErr()
        setSubmitError(formatTreasuryError(contractErr))
        setSubmitPhase("idle")
        return
      }

      setSubmitPhase("signing")
      const sent = await tx.signAndSend()
      setSubmitPhase("submitted")

      if (sent.sendTransactionResponse?.hash) {
        setTxHash(sent.sendTransactionResponse.hash)
      }

      if (sent.result && sent.result.isErr()) {
        setSubmitError(formatTreasuryError(sent.result.unwrapErr()))
        setSubmitPhase("idle")
        return
      }

      setSubmitPhase("success")
      setAmountInput("")
      setBalanceTick((tick) => tick + 1)
    } catch (caught) {
      setSubmitError(formatTreasuryError(caught))
      setSubmitPhase("idle")
    }
  }

  const busy =
    submitPhase === "simulating" ||
    submitPhase === "signing" ||
    submitPhase === "submitted"

  const balanceLabel = !address
    ? "Connect wallet to view balance"
    : balanceLoading
      ? "Loading wallet balance..."
      : balanceError
        ? balanceError
        : walletBalance !== null
          ? `Available in wallet: ${formatTokenAmount(walletBalance)} ${selectedAsset.code}`
          : "Available in wallet: —"

  return (
    <VaultTransferShell
      title="Deposit to Vault"
      subtitle="Add assets to your Astral vault."
    >
      <form onSubmit={handleReviewSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="deposit-vault">Vault</Label>
            <Select
              value={selectedVaultId}
              onValueChange={(value) => {
                if (value !== null) setSelectedVaultId(value)
              }}
            >
              <SelectTrigger id="deposit-vault" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VAULT_OPTIONS.map((vault) => (
                  <SelectItem key={vault.id} value={vault.id}>
                    {vault.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="deposit-allocation">Allocation</Label>
            <Select
              value={selectedAllocationId}
              onValueChange={(value) => {
                if (value !== null) setSelectedAllocationId(value)
              }}
            >
              <SelectTrigger id="deposit-allocation" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ALLOCATION_OPTIONS.map((allocation) => (
                  <SelectItem key={allocation.id} value={allocation.id}>
                    {allocation.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="deposit-asset">Asset</Label>
          <Select
            value={selectedAssetCode}
            onValueChange={(value) => {
              if (value === "USDC" || value === "XLM") {
                setSelectedAssetCode(value)
                setValidationError(null)
              }
            }}
          >
            <SelectTrigger id="deposit-asset" className="w-full">
              <AssetIcon code={selectedAsset.code} />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {config.assets.map((asset) => (
                <SelectItem key={asset.code} value={asset.code}>
                  {asset.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="deposit-amount">Amount</Label>
          <div className="relative">
            <Input
              id="deposit-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="Enter amount"
              value={amountInput}
              aria-invalid={Boolean(validationError && !parsedAmount)}
              onChange={(event) => {
                setAmountInput(event.target.value)
                setValidationError(null)
              }}
              className="pr-24 font-medium tabular-nums"
            />
            <div className="absolute inset-y-0 right-3 flex items-center gap-2">
              {address && walletBalance !== null && walletBalance > 0n && (
                <button
                  type="button"
                  onClick={handleMax}
                  className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-info transition-colors hover:bg-info-container focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  MAX
                </button>
              )}
              <span className="text-xs font-bold text-foreground">
                {selectedAsset.code}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {balanceLabel}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="destination-vault">Destination Vault</Label>
          <div className="flex h-10 items-center justify-between gap-2 rounded-lg bg-muted px-3 dark:bg-[var(--surface-container-high)]">
            <span
              id="destination-vault"
              title={config.contractId || undefined}
              className="truncate font-mono text-[13px] font-medium text-foreground"
            >
              {config.contractId
                ? `${formatAddress(config.contractId, 5, 5)}.ASTRAL`
                : "Not configured (set VITE_TREASURY_CONTRACT_ID)"}
            </span>
            <button
              type="button"
              disabled={!config.contractId}
              onClick={() => void handleCopyDestination()}
              aria-label={
                copied ? "Contract address copied" : "Copy contract address"
              }
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-background/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
            >
              {copied ? (
                <Check className="size-3.5 text-success" />
              ) : (
                <Copy className="size-3.5" />
              )}
            </button>
          </div>
        </div>

        {!config.isConfigured ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg bg-warning-container px-3.5 py-2.5 text-xs leading-relaxed text-on-warning-container"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              {config.hasInvalidContractId
                ? "VITE_TREASURY_CONTRACT_ID is invalid. Provide a valid Soroban contract address (C...)."
                : "Treasury contract ID is not configured yet. Add VITE_TREASURY_CONTRACT_ID to frontend/.env.local to submit live deposits."}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-lg bg-info-container px-3.5 py-2.5 text-xs font-medium text-on-info-container">
            <Info className="size-4 shrink-0" />
            <span>Approve the transaction in your Stellar wallet.</span>
          </div>
        )}

        {validationError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-xs font-medium text-on-error-container"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{validationError}</span>
          </p>
        )}

        <Separator />

        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-bold text-foreground">
            Transaction Summary
          </h2>
          <div className="flex flex-col gap-2">
            <SummaryRow label="Asset" value={selectedAsset.code} />
            <SummaryRow label="Allocation" value={selectedAllocation.label} />
            <SummaryRow
              label="Amount"
              value={
                formattedSummaryAmount
                  ? `${formattedSummaryAmount} ${selectedAsset.code}`
                  : "—"
              }
            />
          </div>
        </div>

        {!address ? (
          <Button
            type="button"
            size="lg"
            onClick={() => void authModal().catch(() => {})}
            className="h-11 w-full rounded-lg text-sm font-semibold"
          >
            <Wallet className="size-4" />
            Connect Wallet to Deposit
          </Button>
        ) : (
          <Button
            type="submit"
            size="lg"
            disabled={!config.isConfigured}
            className="h-11 w-full rounded-lg text-sm font-semibold"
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
            <DialogTitle>
              {submitPhase === "success"
                ? "Deposit Confirmed"
                : "Review Deposit"}
            </DialogTitle>
            <DialogDescription>
              {submitPhase === "success"
                ? "Your deposit has been executed on the Astral treasury contract."
                : "Confirm the details below before signing in your Stellar wallet."}
            </DialogDescription>
          </DialogHeader>

          {submitPhase === "success" ? (
            <div className="flex flex-col gap-4 py-1">
              <div className="flex items-start gap-2.5 rounded-lg bg-success-container px-3.5 py-3 text-sm text-on-success-container">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">Transaction confirmed</p>
                  <p className="mt-0.5 text-xs">
                    Funds were transferred to the treasury contract.
                  </p>
                </div>
              </div>
              {txHash && (
                <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs">
                  <span className="font-mono text-muted-foreground">
                    {formatAddress(txHash, 8, 8)}
                  </span>
                  <a
                    href={getExplorerTxUrl(txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-info hover:underline"
                  >
                    Explorer
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => {
                    setReviewOpen(false)
                    setSubmitPhase("idle")
                    setTxHash(null)
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-muted/40 p-4">
                <SummaryRow label="Vault" value={selectedVault.label} />
                <SummaryRow
                  label="Allocation"
                  value={selectedAllocation.label}
                />
                <SummaryRow label="Asset" value={selectedAsset.code} />
                <SummaryRow
                  label="Amount"
                  value={
                    formattedSummaryAmount
                      ? `${formattedSummaryAmount} ${selectedAsset.code}`
                      : "—"
                  }
                />
                <Separator className="my-0.5" />
                <SummaryRow
                  label="From"
                  value={address ? formatAddress(address, 6, 5) : "—"}
                  mono
                />
                <SummaryRow
                  label="Treasury Contract"
                  value={
                    config.contractId
                      ? formatAddress(config.contractId, 6, 5)
                      : "—"
                  }
                  mono
                />
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Note: The current treasury contract tracks balances per asset
                address. Vault and allocation selections are display context for
                this transfer.
              </p>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-xs font-medium text-on-error-container"
                >
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{submitError}</span>
                </div>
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
                  onClick={() => void handleConfirmDeposit()}
                >
                  {busy && <Loader2 className="size-4 animate-spin" />}
                  {submitPhase === "simulating"
                    ? "Simulating…"
                    : submitPhase === "signing"
                      ? "Waiting for wallet…"
                      : submitPhase === "submitted"
                        ? "Confirming…"
                        : "Confirm & Sign"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </VaultTransferShell>
  )
}

export default VaultDepositPage
