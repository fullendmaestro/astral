import { useEffect, useMemo, useState, type FormEvent } from "react"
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
  fetchTreasuryBalance,
  fetchTreasuryOwner,
  formatAddress,
  formatInputDisplayAmount,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
  isValidStellarAccount,
  parseTokenAmount,
} from "@/lib/treasury"

type SubmitPhase = "idle" | "simulating" | "signing" | "submitted" | "success"

export function VaultWithdrawPage() {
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
  const [recipientInput, setRecipientInput] = useState("")

  const [balanceTick, setBalanceTick] = useState(0)
  const [balanceState, setBalanceState] = useState<{
    key: string
    value: bigint | null
    error: string | null
  }>({ key: "", value: null, error: null })
  const [ownerState, setOwnerState] = useState<{
    contractId: string
    owner: string | null
  }>({ contractId: "", owner: null })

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

  const trimmedRecipient = recipientInput.trim()
  const recipientValid =
    trimmedRecipient.length > 0 && isValidStellarAccount(trimmedRecipient)
  const parsedAmount = useMemo(
    () => parseTokenAmount(amountInput, selectedAsset.decimals),
    [amountInput, selectedAsset.decimals]
  )
  const formattedSummaryAmount = useMemo(
    () => formatInputDisplayAmount(amountInput),
    [amountInput]
  )

  const balanceKey = config.contractId
    ? `${config.contractId}:${selectedAsset.contractId}:${balanceTick}`
    : ""
  const treasuryBalance =
    balanceKey && balanceState.key === balanceKey ? balanceState.value : null
  const balanceError =
    balanceKey && balanceState.key === balanceKey ? balanceState.error : null
  const balanceLoading = Boolean(balanceKey) && balanceState.key !== balanceKey
  const treasuryOwner =
    config.contractId && ownerState.contractId === config.contractId
      ? ownerState.owner
      : null

  const isOwnerMismatch =
    Boolean(address) &&
    Boolean(treasuryOwner) &&
    address !== treasuryOwner

  useEffect(() => {
    if (!config.contractId || !balanceKey) return

    let cancelled = false

    fetchTreasuryBalance(config.contractId, selectedAsset.contractId)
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
            error: `Unable to load treasury ${selectedAsset.code} balance`,
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [config.contractId, balanceKey, selectedAsset.contractId, selectedAsset.code])

  useEffect(() => {
    if (!config.contractId) return

    let cancelled = false
    const activeContractId = config.contractId

    fetchTreasuryOwner(activeContractId)
      .then((owner) => {
        if (!cancelled) {
          setOwnerState({ contractId: activeContractId, owner })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setOwnerState({ contractId: activeContractId, owner: null })
        }
      })

    return () => {
      cancelled = true
    }
  }, [config.contractId])

  const handleMax = () => {
    if (treasuryBalance === null || treasuryBalance <= 0n) return
    const divisor = 10n ** BigInt(STELLAR_DECIMALS)
    const whole = treasuryBalance / divisor
    const fraction = (treasuryBalance % divisor)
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
      return "Connect the treasury owner wallet before reviewing a withdrawal."
    }
    if (isOwnerMismatch && treasuryOwner) {
      return `Only the treasury owner (${formatAddress(treasuryOwner, 5, 5)}) can authorize withdrawals.`
    }
    if (!parsedAmount) {
      return "Enter a valid positive amount (up to 7 decimal places)."
    }
    if (treasuryBalance !== null && parsedAmount > treasuryBalance) {
      return `Amount exceeds the available treasury balance (${formatTokenAmount(treasuryBalance)} ${selectedAsset.code}).`
    }
    if (!trimmedRecipient) {
      return "Enter a recipient Stellar wallet address (G...)."
    }
    if (!recipientValid) {
      return "Recipient must be a valid Stellar public key starting with G."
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

  const handleConfirmWithdrawal = async () => {
    if (!address || !parsedAmount || !recipientValid || !config.contractId) {
      return
    }

    setSubmitError(null)
    setSubmitPhase("simulating")

    try {
      const client = createTreasuryClient({
        contractId: config.contractId,
        publicKey: address,
        signTransaction,
      })

      const tx = await client.withdraw({
        token: selectedAsset.contractId,
        to: trimmedRecipient,
        amount: parsedAmount,
      })

      if (tx.result && tx.result.isErr()) {
        setSubmitError(formatTreasuryError(tx.result.unwrapErr()))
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
      setRecipientInput("")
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

  const balanceLabel = !config.isConfigured
    ? "Available balance: configure treasury contract ID"
    : balanceLoading
      ? "Loading treasury balance..."
      : balanceError
        ? balanceError
        : treasuryBalance !== null
          ? `Available balance: ${formatTokenAmount(treasuryBalance)} ${selectedAsset.code}`
          : "Available balance: —"

  return (
    <VaultTransferShell
      title="Withdraw from Vault"
      subtitle="Send assets from your Astral vault."
    >
      <form onSubmit={handleReviewSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="withdraw-vault">Source Vault</Label>
            <Select
              value={selectedVaultId}
              onValueChange={(value) => {
                if (value !== null) setSelectedVaultId(value)
              }}
            >
              <SelectTrigger id="withdraw-vault" className="w-full">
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
            <Label htmlFor="withdraw-allocation">Allocation</Label>
            <Select
              value={selectedAllocationId}
              onValueChange={(value) => {
                if (value !== null) setSelectedAllocationId(value)
              }}
            >
              <SelectTrigger id="withdraw-allocation" className="w-full">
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
          <Label htmlFor="withdraw-asset">Asset</Label>
          <Select
            value={selectedAssetCode}
            onValueChange={(value) => {
              if (value === "USDC" || value === "XLM") {
                setSelectedAssetCode(value)
                setValidationError(null)
              }
            }}
          >
            <SelectTrigger id="withdraw-asset" className="w-full">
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
          <Label htmlFor="withdraw-amount">Amount</Label>
          <div className="relative">
            <Input
              id="withdraw-amount"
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
              {treasuryBalance !== null && treasuryBalance > 0n && (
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
          <Label htmlFor="recipient-address">Recipient Wallet Address</Label>
          <Input
            id="recipient-address"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Enter Stellar wallet address (G...)"
            value={recipientInput}
            aria-invalid={trimmedRecipient.length > 0 && !recipientValid}
            onChange={(event) => {
              setRecipientInput(event.target.value)
              setValidationError(null)
            }}
            className="font-mono text-[13px]"
          />
          {trimmedRecipient.length > 0 && !recipientValid && (
            <p className="text-xs text-destructive">
              Enter a valid Stellar public key starting with G.
            </p>
          )}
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
                : "Treasury contract ID is not configured yet. Add VITE_TREASURY_CONTRACT_ID to frontend/.env.local to submit live withdrawals."}
            </span>
          </div>
        ) : isOwnerMismatch && treasuryOwner ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg bg-warning-container px-3.5 py-2.5 text-xs leading-relaxed text-on-warning-container"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              Connected wallet is not the treasury owner. Switch to{" "}
              <span className="font-mono font-semibold">
                {formatAddress(treasuryOwner, 5, 5)}
              </span>{" "}
              to authorize withdrawals.
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-lg bg-info-container px-3.5 py-2.5 text-xs font-medium text-on-info-container">
            <Info className="size-4 shrink-0" />
            <span>
              Requires treasury owner signature
              {treasuryOwner
                ? ` (${formatAddress(treasuryOwner, 4, 4)})`
                : ""}{" "}
              to authorize withdrawal.
            </span>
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
            <SummaryRow
              label="Amount"
              value={
                formattedSummaryAmount
                  ? `${formattedSummaryAmount} ${selectedAsset.code}`
                  : "—"
              }
            />
            <SummaryRow
              label="Recipient"
              value={
                recipientValid
                  ? formatAddress(trimmedRecipient, 6, 5)
                  : "—"
              }
              mono={recipientValid}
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
            Connect Wallet to Withdraw
          </Button>
        ) : (
          <Button
            type="submit"
            size="lg"
            disabled={!config.isConfigured || isOwnerMismatch}
            className="h-11 w-full rounded-lg text-sm font-semibold"
          >
            Review Withdrawal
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
                ? "Withdrawal Confirmed"
                : "Review Withdrawal"}
            </DialogTitle>
            <DialogDescription>
              {submitPhase === "success"
                ? "Your withdrawal has been executed on the Astral treasury contract."
                : "Confirm the details below before signing with the treasury owner wallet."}
            </DialogDescription>
          </DialogHeader>

          {submitPhase === "success" ? (
            <div className="flex flex-col gap-4 py-1">
              <div className="flex items-start gap-2.5 rounded-lg bg-success-container px-3.5 py-3 text-sm text-on-success-container">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-semibold">Transaction confirmed</p>
                  <p className="mt-0.5 text-xs">
                    Funds were sent from the treasury contract to the recipient.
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
                <SummaryRow label="Source Vault" value={selectedVault.label} />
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
                  label="Treasury Contract"
                  value={
                    config.contractId
                      ? formatAddress(config.contractId, 6, 5)
                      : "—"
                  }
                  mono
                />
                <SummaryRow
                  label="Recipient"
                  value={
                    recipientValid
                      ? formatAddress(trimmedRecipient, 6, 5)
                      : "—"
                  }
                  mono
                />
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Note: Withdrawals are authorized by the single stored treasury
                owner on the current contract. Ensure the recipient account has
                a trustline for non-native assets like USDC.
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
                  onClick={() => void handleConfirmWithdrawal()}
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

export default VaultWithdrawPage
