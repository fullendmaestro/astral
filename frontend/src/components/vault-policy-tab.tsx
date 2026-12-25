import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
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
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react"

import { CopyButton } from "@/components/copy-button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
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
  MAX_WITHDRAWAL_AMOUNT,
  STELLAR_DECIMALS,
  createTreasuryClient,
  fetchMaxWithdrawalAmount,
  formatAddress,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  isUnlimitedWithdrawalCap,
  parseTokenAmount,
} from "@/lib/treasury"
import { fetchVaultPolicy } from "@/lib/vault-api"

type Phase = "idle" | "simulating" | "signing" | "confirming" | "success"

const CAP_PRESETS = [
  { label: "100", value: "100" },
  { label: "1,000", value: "1000" },
  { label: "10,000", value: "10000" },
]

export interface VaultPolicyTabProps {
  contractId: string
  onChainMembers: string[]
  threshold: number
  initialPolicy: bigint | null
  policyError: string | null
  onPolicyUpdated: (amount: bigint) => void
}

export function VaultPolicyTab({
  contractId,
  onChainMembers,
  threshold,
  initialPolicy,
  policyError,
  onPolicyUpdated,
}: VaultPolicyTabProps) {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()

  const [policyOverride, setPolicyOverride] = useState<{
    contractId: string
    value: bigint | null
    error: string | null
  } | null>(null)
  const [apiPolicyResult, setApiPolicyResult] = useState<{
    contractId: string
    value: bigint | null
    error: string | null
  } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [apiRefreshing, setApiRefreshing] = useState(false)

  const [capInput, setCapInput] = useState("")
  const [useUnrestricted, setUseUnrestricted] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>("idle")
  const [txHash, setTxHash] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const activePolicyOverride =
    policyOverride?.contractId === contractId ? policyOverride : null
  const policyAmount = activePolicyOverride
    ? activePolicyOverride.value
    : initialPolicy
  const onChainError = activePolicyOverride
    ? activePolicyOverride.error
    : policyError
  const activeApiPolicy =
    apiPolicyResult?.contractId === contractId ? apiPolicyResult : null
  const apiPolicy = {
    value: activeApiPolicy?.value ?? null,
    error: activeApiPolicy?.error ?? null,
    loading: activeApiPolicy === null || apiRefreshing,
  }

  const isMember = !!address && onChainMembers.includes(address)
  const busy = phase !== "idle" && phase !== "success"

  const fetchAndStoreBackendPolicy = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const value = await fetchVaultPolicy(contractId, signal)
        if (signal?.aborted) return
        setApiPolicyResult({ contractId, value, error: null })
      } catch (caught) {
        if (signal?.aborted) return
        setApiPolicyResult({
          contractId,
          value: null,
          error:
            caught instanceof Error
              ? caught.message
              : "Backend policy endpoint unavailable.",
        })
      }
    },
    [contractId]
  )

  useEffect(() => {
    const controller = new AbortController()
    void fetchVaultPolicy(contractId, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return
        setApiPolicyResult({ contractId, value, error: null })
      })
      .catch((caught) => {
        if (controller.signal.aborted) return
        setApiPolicyResult({
          contractId,
          value: null,
          error:
            caught instanceof Error
              ? caught.message
              : "Backend policy endpoint unavailable.",
        })
      })
    return () => controller.abort()
  }, [contractId])

  const refreshPolicy = useCallback(async () => {
    setRefreshing(true)
    setApiRefreshing(true)
    try {
      const value = await fetchMaxWithdrawalAmount(contractId)
      setPolicyOverride({ contractId, value, error: null })
      onPolicyUpdated(value)
    } catch (caught) {
      setPolicyOverride({
        contractId,
        value: null,
        error:
          caught instanceof Error
            ? caught.message
            : "Unable to read withdrawal policy from Soroban RPC.",
      })
    } finally {
      await fetchAndStoreBackendPolicy()
      setApiRefreshing(false)
      setRefreshing(false)
    }
  }, [contractId, fetchAndStoreBackendPolicy, onPolicyUpdated])

  const targetAmount = useMemo(() => {
    if (useUnrestricted) return MAX_WITHDRAWAL_AMOUNT
    return parseTokenAmount(capInput, STELLAR_DECIMALS)
  }, [capInput, useUnrestricted])

  const isLegacyUnavailable = policyAmount === null && Boolean(onChainError)
  const isUnrestricted =
    policyAmount !== null && isUnlimitedWithdrawalCap(policyAmount)
  const apiMatchesChain =
    policyAmount !== null &&
    apiPolicy.value !== null &&
    apiPolicy.value === policyAmount

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    setSubmitError(null)
    setTxHash(null)

    if (!address) {
      setFormError("Connect an on-chain vault member wallet first.")
      return
    }
    if (!isMember) {
      setFormError(
        "Only an on-chain vault member can update the withdrawal policy."
      )
      return
    }
    if (!targetAmount || targetAmount <= 0n) {
      setFormError(
        "Enter a positive withdrawal cap with up to 7 decimal places."
      )
      return
    }
    if (targetAmount > MAX_WITHDRAWAL_AMOUNT) {
      setFormError("Amount exceeds the maximum supported Soroban i128 value.")
      return
    }

    setPhase("idle")
    setReviewOpen(true)
  }

  async function submitPolicyUpdate() {
    if (!address || !targetAmount || !isMember) return
    setSubmitError(null)
    setTxHash(null)
    setPhase("simulating")

    try {
      const client = createTreasuryClient({
        contractId,
        publicKey: address,
        signTransaction,
      })
      const tx = await client.set_max_withdrawal_amount({
        member: address,
        amount: targetAmount,
      })
      if (tx.result.isErr()) {
        throw new Error(formatTreasuryError(tx.result.unwrapErr()))
      }

      setPhase("signing")
      const sent = await tx.signAndSend()
      if (sent.sendTransactionResponse?.hash) {
        setTxHash(sent.sendTransactionResponse.hash)
      }

      setPhase("confirming")
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }

      setPolicyOverride({ contractId, value: targetAmount, error: null })
      onPolicyUpdated(targetAmount)
      setCapInput("")
      setUseUnrestricted(false)
      setPhase("success")
      setReviewOpen(false)
      void fetchAndStoreBackendPolicy()
    } catch (caught) {
      setSubmitError(formatTreasuryError(caught))
      setPhase("idle")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
            Withdrawal Policy
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            On-chain per-proposal spending limit enforced by{" "}
            <span className="font-mono">propose_withdrawal</span>.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refreshPolicy()}
          disabled={refreshing}
          className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
        >
          <RefreshCw
            className={refreshing ? "size-3.5 animate-spin" : "size-3.5"}
          />
          Refresh Policy
        </Button>
      </div>

      {isLegacyUnavailable && (
        <Alert variant="destructive">
          <AlertTitle>Withdrawal policy method unavailable</AlertTitle>
          <AlertDescription>
            This vault contract did not respond to{" "}
            <span className="font-mono">get_max_withdrawal_amount</span>.
            Vaults deployed before the policy upgrade require a new vault
            created from a factory configured with the updated treasury WASM.
            {onChainError ? ` (${onChainError})` : ""}
          </AlertDescription>
        </Alert>
      )}

      {phase === "success" && txHash && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-success-container px-4 py-3 text-sm text-on-success-container">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">Withdrawal policy updated on-chain</p>
              <p className="mt-0.5 text-xs">
                Proposals above the new cap will now be rejected by the Soroban
                contract.
              </p>
            </div>
          </div>
          <a
            href={getExplorerTxUrl(txHash)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold hover:underline"
          >
            {formatAddress(txHash, 6, 4)}
            <ExternalLink className="size-3.5" />
          </a>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.9fr)]">
        {/* Left: Active On-Chain Policy */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-container-low px-5 py-3.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-info" />
              <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Active Contract Rules
              </span>
            </div>
            {policyAmount !== null ? (
              <Badge
                className={
                  isUnrestricted
                    ? "h-6 rounded-md border-transparent bg-info-container px-2.5 text-xs font-semibold text-on-info-container"
                    : "h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container"
                }
              >
                {isUnrestricted ? "Unrestricted" : "Enforced"}
              </Badge>
            ) : (
              <Badge className="h-6 rounded-md border-transparent bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container">
                Unavailable
              </Badge>
            )}
          </div>

          <div className="divide-y divide-border">
            <div className="px-5 py-5">
              <div className="text-xs font-medium text-muted-foreground">
                Maximum withdrawal per proposal
              </div>
              <div className="mt-1.5 font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">
                {policyAmount === null
                  ? "—"
                  : isUnrestricted
                    ? "No cap (unrestricted)"
                    : `${formatTokenAmount(policyAmount, STELLAR_DECIMALS)}`}
                {policyAmount !== null && !isUnrestricted && (
                  <span className="ml-2 text-sm font-medium text-muted-foreground">
                    token units
                  </span>
                )}
              </div>
              {policyAmount !== null && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span>Raw smallest-unit value:</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-container-low px-2 py-0.5 font-mono text-[11px] text-foreground">
                    {policyAmount.toString()}
                    <CopyButton
                      value={policyAmount.toString()}
                      label="Copy raw policy amount"
                    />
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Approval Quorum
                </div>
                <div className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                  {threshold}-of-{onChainMembers.length} signers
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Meeting quorum unlocks manual execution via{" "}
                  <span className="font-mono">execute_withdrawal</span>.
                </p>
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Unit Precision
                </div>
                <div className="mt-1 text-sm font-semibold text-foreground tabular-nums">
                  {STELLAR_DECIMALS} decimals
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Single shared cap applied in each token&apos;s smallest unit
                  (10<sup>{STELLAR_DECIMALS}</sup> per 1.00 token).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container-low/65 px-5 py-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-mono">/api/vaults/.../policy</span>
                {apiPolicy.loading ? (
                  <span>Checking backend sync...</span>
                ) : apiMatchesChain ? (
                  <span className="font-semibold text-on-success-container dark:text-success">
                    Matches on-chain state
                  </span>
                ) : apiPolicy.value !== null ? (
                  <span className="font-semibold text-warning">
                    Differs ({apiPolicy.value.toString()})
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {apiPolicy.error ?? "Unavailable"}
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                {formatAddress(contractId, 6, 4)}
                <CopyButton value={contractId} label="Copy vault contract ID" />
              </span>
            </div>
          </div>
        </div>

        {/* Right: Update Policy Form */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <h3 className="font-heading text-sm font-bold text-foreground">
            Update Withdrawal Cap
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Any on-chain vault member can authorize{" "}
            <span className="font-mono">set_max_withdrawal_amount</span> with
            their connected wallet.
          </p>

          <form onSubmit={handleReview} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="policy-cap-input">
                Max withdrawal per proposal (token units)
              </Label>
              <Input
                id="policy-cap-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="100.00"
                value={useUnrestricted ? "" : capInput}
                onChange={(event) => {
                  setUseUnrestricted(false)
                  setCapInput(event.target.value)
                }}
                disabled={busy || isLegacyUnavailable}
                className="tabular-nums"
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {CAP_PRESETS.map((preset) => {
                  const active = !useUnrestricted && capInput === preset.value
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      disabled={busy || isLegacyUnavailable}
                      onClick={() => {
                        setUseUnrestricted(false)
                        setCapInput(preset.value)
                        setFormError(null)
                      }}
                      className={
                        active
                          ? "rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
                          : "rounded-md border border-border bg-surface-container-low px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-container"
                      }
                    >
                      {preset.label}
                    </button>
                  )
                })}
                <button
                  type="button"
                  disabled={busy || isLegacyUnavailable}
                  onClick={() => {
                    setUseUnrestricted(true)
                    setCapInput("")
                    setFormError(null)
                  }}
                  className={
                    useUnrestricted
                      ? "rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
                      : "rounded-md border border-border bg-surface-container-low px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-surface-container"
                  }
                >
                  Unrestricted
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                {useUnrestricted ? (
                  <>
                    Sets cap to{" "}
                    <span className="font-mono">i128::MAX</span> (removes
                    practical limit).
                  </>
                ) : targetAmount ? (
                  <>
                    On-chain amount:{" "}
                    <span className="font-mono text-foreground tabular-nums">
                      {targetAmount.toString()}
                    </span>{" "}
                    smallest units.
                  </>
                ) : (
                  `Enter a positive amount (up to ${STELLAR_DECIMALS} decimal places).`
                )}
              </p>
            </div>

            {address && !isMember && (
              <div className="flex items-start gap-2 rounded-lg bg-warning-container px-3 py-2.5 text-xs text-on-warning-container">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  Connected wallet ({formatAddress(address, 4, 4)}) is not an
                  on-chain member of this vault.
                </span>
              </div>
            )}

            {(formError || submitError) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg bg-error-container px-3 py-2 text-xs text-on-error-container"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{formError ?? submitError}</span>
              </div>
            )}

            {!address ? (
              <Button
                type="button"
                className="w-full font-semibold"
                onClick={() => void authModal().catch(() => {})}
                disabled={isLegacyUnavailable}
              >
                <Wallet className="size-4" />
                Connect member wallet
              </Button>
            ) : (
              <Button
                type="submit"
                className="w-full font-semibold"
                disabled={
                  busy || !isMember || isLegacyUnavailable || !targetAmount
                }
              >
                Review Policy Update
              </Button>
            )}
          </form>
        </div>
      </div>

      {/* Confirmation dialog */}
      <Dialog
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!busy) setReviewOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">
              Confirm Policy Update
            </DialogTitle>
            <DialogDescription>
              This submits <span className="font-mono">set_max_withdrawal_amount</span>{" "}
              to the vault contract on Soroban.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 rounded-lg border border-border bg-surface-container-low/60 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Current cap</span>
              <span className="font-semibold text-foreground tabular-nums">
                {policyAmount === null
                  ? "—"
                  : isUnrestricted
                    ? "Unrestricted"
                    : formatTokenAmount(policyAmount, STELLAR_DECIMALS)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">New cap</span>
              <span className="font-semibold text-foreground tabular-nums">
                {useUnrestricted
                  ? "Unrestricted (i128::MAX)"
                  : targetAmount
                    ? formatTokenAmount(targetAmount, STELLAR_DECIMALS)
                    : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Raw i128 amount</span>
              <span className="max-w-[200px] truncate font-mono text-foreground">
                {targetAmount?.toString() ?? "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Authorizing member</span>
              <span className="font-mono text-foreground">
                {address ? formatAddress(address, 6, 4) : "—"}
              </span>
            </div>
          </div>

          {submitError && (
            <p role="alert" className="text-xs text-destructive">
              {submitError}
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
              onClick={() => void submitPolicyUpdate()}
            >
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              {phase === "simulating"
                ? "Simulating..."
                : phase === "signing"
                  ? "Waiting for wallet..."
                  : phase === "confirming"
                    ? "Updating policy..."
                    : "Confirm Update"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
