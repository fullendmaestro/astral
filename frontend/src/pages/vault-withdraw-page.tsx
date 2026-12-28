import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"
import {
  useAddress,
  useKitActions,
  useKitModals,
} from "@stellar-wallets-kit/react"
import {
  AlertCircle,
  ExternalLink,
  Info,
  LoaderCircle,
  Wallet,
} from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { SuccessIcon } from "@/components/success-icon"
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
  fetchMaxWithdrawalAmount,
  fetchTreasuryBalance,
  formatAddress,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
  isUnlimitedWithdrawalCap,
  isValidStellarAccount,
  parseTokenAmount,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type Phase = "idle" | "simulating" | "signing" | "confirming" | "success"

export function VaultWithdrawPage() {
  const { contractId = "" } = useParams()
  const [searchParams] = useSearchParams()
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()
  const config = useMemo(() => getTreasuryConfig(), [])

  const initialAssetId = useMemo(() => {
    const paramToken = searchParams.get("token")
    if (
      paramToken &&
      config.assets.some((asset) => asset.contractId === paramToken)
    ) {
      return paramToken
    }
    return config.assets[0]?.contractId ?? ""
  }, [config.assets, searchParams])

  const initialAmount = useMemo(() => {
    const paramAmount = searchParams.get("amount") ?? ""
    return /^\d+(\.\d+)?$/.test(paramAmount) ? paramAmount : ""
  }, [searchParams])

  const initialRecipient = useMemo(() => {
    const paramRecipient = searchParams.get("recipient")?.trim() ?? ""
    return isValidStellarAccount(paramRecipient) ? paramRecipient : ""
  }, [searchParams])

  const [vaultResult, setVaultResult] = useState<{
    contractId: string
    vault?: VaultRecord
    error?: string
  } | null>(null)
  const [memberResult, setMemberResult] = useState<{
    key: string
    status: "member" | "not-member" | "error"
    threshold: number | null
    error?: string
  } | null>(null)
  const [policyResult, setPolicyResult] = useState<{
    contractId: string
    maxWithdrawalAmount: bigint | null
    unavailable: boolean
  } | null>(null)
  const [assetId, setAssetId] = useState(initialAssetId)
  const [amount, setAmount] = useState(initialAmount)
  const [recipient, setRecipient] = useState(initialRecipient)
  const [balanceResult, setBalanceResult] = useState<{
    key: string
    value: bigint | null
    error: string | null
  } | null>(null)
  const [phase, setPhase] = useState<Phase>("idle")
  const [reviewOpen, setReviewOpen] = useState(false)
  const [proposalId, setProposalId] = useState<number | null>(null)
  const [proposalExecuted, setProposalExecuted] = useState(false)
  const [txHash, setTxHash] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const selectedAsset =
    config.assets.find((asset) => asset.contractId === assetId) ??
    config.assets[0]
  const parsedAmount = useMemo(
    () => parseTokenAmount(amount, selectedAsset?.decimals),
    [amount, selectedAsset?.decimals]
  )
  const trimmedRecipient = recipient.trim()
  const recipientValid = isValidStellarAccount(trimmedRecipient)
  const activeVaultResult =
    vaultResult?.contractId === contractId ? vaultResult : null
  const vault = activeVaultResult?.vault ?? null
  const vaultLoading = activeVaultResult === null
  const vaultError = activeVaultResult?.error ?? null
  const memberKey = address && vault ? `${vault.contract_id}:${address}` : ""
  const activeMemberResult =
    memberKey && memberResult?.key === memberKey ? memberResult : null
  const memberStatus =
    !address || !vault ? "unknown" : (activeMemberResult?.status ?? "loading")
  const threshold = activeMemberResult?.threshold ?? null
  const balanceKey =
    vault && selectedAsset
      ? `${vault.contract_id}:${selectedAsset.contractId}`
      : ""
  const activeBalanceResult =
    balanceKey && balanceResult?.key === balanceKey ? balanceResult : null
  const vaultBalance = activeBalanceResult?.value ?? null
  const balanceError = activeBalanceResult?.error ?? null
  const balanceLoading = Boolean(balanceKey) && activeBalanceResult === null
  const activePolicyResult =
    policyResult?.contractId === contractId ? policyResult : null
  const maxWithdrawalAmount = activePolicyResult?.maxWithdrawalAmount ?? null
  const hasEnforcedCap =
    maxWithdrawalAmount !== null &&
    !isUnlimitedWithdrawalCap(maxWithdrawalAmount)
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
    if (!vault) return
    let cancelled = false
    fetchMaxWithdrawalAmount(vault.contract_id)
      .then((value) => {
        if (!cancelled) {
          setPolicyResult({
            contractId: vault.contract_id,
            maxWithdrawalAmount: value,
            unavailable: false,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPolicyResult({
            contractId: vault.contract_id,
            maxWithdrawalAmount: null,
            unavailable: true,
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [vault])

  useEffect(() => {
    if (!address || !vault || !memberKey) return
    let cancelled = false
    const client = createTreasuryClient({ contractId: vault.contract_id })
    Promise.all([client.is_member({ member: address }), client.get_threshold()])
      .then(([memberResult, thresholdResult]) => {
        if (cancelled) return
        setMemberResult({
          key: memberKey,
          status: memberResult.result ? "member" : "not-member",
          threshold: thresholdResult.result,
        })
      })
      .catch((membershipError) => {
        if (!cancelled) {
          setMemberResult({
            key: memberKey,
            status: "error",
            threshold: null,
            error:
              membershipError instanceof Error
                ? membershipError.message
                : "Unable to verify vault membership on-chain.",
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [address, memberKey, vault])

  useEffect(() => {
    if (!vault || !selectedAsset || !balanceKey) return
    let cancelled = false
    fetchTreasuryBalance(vault.contract_id, selectedAsset.contractId)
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
                : `Unable to load vault ${selectedAsset.code} balance.`,
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [balanceKey, selectedAsset, vault])

  function validate(): string | null {
    if (!vault)
      return "Select a registered vault before proposing a withdrawal."
    if (!address) return "Connect a vault member wallet before proposing."
    if (memberStatus === "loading" || memberStatus === "unknown") {
      return "Wait for the connected wallet's vault membership to be verified."
    }
    if (memberStatus === "error") {
      return "Vault membership could not be verified. Refresh the page and try again."
    }
    if (memberStatus !== "member") {
      return "Only an on-chain vault member can propose a withdrawal."
    }
    if (!selectedAsset) return "No supported asset is configured."
    if (!parsedAmount)
      return "Enter a positive amount with up to 7 decimal places."
    if (hasEnforcedCap && maxWithdrawalAmount !== null && parsedAmount > maxWithdrawalAmount) {
      return `Amount exceeds the vault's withdrawal policy cap of ${formatTokenAmount(maxWithdrawalAmount, selectedAsset.decimals)}.`
    }
    if (vaultBalance !== null && parsedAmount > vaultBalance) {
      return `Amount exceeds the vault balance of ${formatTokenAmount(vaultBalance)} ${selectedAsset.code}.`
    }
    if (!recipientValid)
      return "Enter a valid Stellar recipient address (G...)."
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
    setProposalId(null)
    setProposalExecuted(false)
    setTxHash(null)
    try {
      const client = createTreasuryClient({
        contractId: vault.contract_id,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.propose_withdrawal({
        proposer: address,
        token: selectedAsset.contractId,
        to: trimmedRecipient,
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

      const id = sent.result.unwrap()
      setProposalId(id)
      setProposalExecuted(false)
      setPhase("success")
      setReviewOpen(false)
      setAmount("")
    } catch (caught) {
      setError(formatTreasuryError(caught))
      setPhase("idle")
    }
  }

  const balanceLabel = balanceLoading
    ? "Loading vault balance..."
    : balanceError
      ? balanceError
      : vaultBalance !== null
        ? `Available: ${formatTokenAmount(vaultBalance)} ${selectedAsset?.code}`
        : "Vault balance unavailable."

  if (vaultLoading) {
    return (
      <VaultTransferShell
        title="Withdraw from Vault"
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
        title="Withdraw from Vault"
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
      title="Withdraw from Vault"
      subtitle={`Send assets from ${vault.name}.`}
      backTo={`/vaults/${vault.contract_id}`}
      backLabel="Back to vault details"
      showHeader={phase !== "success"}
    >
      {phase === "success" ? (
        <div className="space-y-4">
          <header className="flex flex-col items-center text-center">
            <SuccessIcon className="size-14" />
            <span className="mt-2 rounded-full bg-success-container px-2.5 py-1 text-[11px] font-semibold text-on-success-container">
              {proposalExecuted ? "Settled on Stellar" : `1-of-${threshold ?? 1} signed`}
            </span>
            <h2 className="mt-2 font-heading text-xl font-semibold tracking-tight">
                {proposalExecuted
                  ? "Withdrawal complete"
                  : "Withdrawal proposed"}
            </h2>
            <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {proposalExecuted
                  ? `Proposal #${proposalId} reached its approval threshold and the funds were sent.`
                  : threshold === 1
                    ? `Proposal #${proposalId} meets the 1-of-1 approval threshold and is ready to execute from Consensus.`
                    : `Proposal #${proposalId} includes your approval and needs ${Math.max((threshold ?? 1) - 1, 0)} more member approval${(threshold ?? 1) - 1 === 1 ? "" : "s"}.`}
            </p>
          </header>
          <div className="space-y-2 rounded-xl border border-border bg-muted/50 p-3.5">
            <SummaryRow label="Proposal ID" value={`#PROP-${proposalId}`} mono />
            <SummaryRow label="Source vault" value={vault.name} />
            <SummaryRow label="Recipient" value={formatAddress(trimmedRecipient, 6, 5)} mono />
            <SummaryRow
              label="Amount"
              value={parsedAmount && selectedAsset ? `${formatTokenAmount(parsedAmount, selectedAsset.decimals)} ${selectedAsset.code}` : "—"}
            />
            {txHash && (
              <SummaryRow
                label="Transaction hash"
                value={<a href={getExplorerTxUrl(txHash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">{formatAddress(txHash, 6, 4)} <ExternalLink className="size-3" /></a>}
                mono
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Button
              className="w-full"
              render={<Link to={proposalExecuted ? `/vaults/${vault.contract_id}` : "/consensus"} />}
            >
              {proposalExecuted ? "View vault" : "View consensus queue"} <ExternalLink className="size-4" />
            </Button>
            {!proposalExecuted && (
              <Button
                variant="outline"
                className="w-full"
                render={<Link to={`/vaults/${vault.contract_id}`} />}
              >
                Back to vault
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <form onSubmit={review} className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm leading-none font-medium">Source Vault</p>
              <div className="flex h-9 items-center justify-between gap-3 rounded-lg border border-border bg-muted/70 px-3 text-xs">
                <span className="truncate">{vault.name}</span>
                <span className="shrink-0 font-mono text-muted-foreground">
                  {formatAddress(vault.contract_id, 6, 5)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="withdraw-asset">Asset</Label>
              <Select
                value={assetId}
                onValueChange={(value) => value && setAssetId(value)}
              >
                <SelectTrigger id="withdraw-asset" className="w-full">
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
              <Label htmlFor="withdraw-amount">Amount</Label>
              <div className="relative">
                <Input
                  id="withdraw-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="pr-16 tabular-nums"
                  disabled={busy}
                />
                <span className="absolute inset-y-0 right-3 flex items-center text-xs font-semibold">
                  {selectedAsset.code}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{balanceLabel}</p>
              {hasEnforcedCap && maxWithdrawalAmount !== null && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Policy cap:{" "}
                  {formatTokenAmount(
                    maxWithdrawalAmount,
                    selectedAsset.decimals
                  )}{" "}
                  per proposal
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="withdraw-recipient">Recipient address</Label>
              <Input
                id="withdraw-recipient"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="G..."
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
                aria-invalid={trimmedRecipient.length > 0 && !recipientValid}
                disabled={busy}
              />
              {trimmedRecipient.length > 0 && !recipientValid && (
                <p className="text-xs text-destructive">
                  Enter a valid Stellar public key beginning with G.
                </p>
              )}
            </div>

            {address && memberStatus === "not-member" && (
              <div className="flex items-start gap-2 rounded-lg bg-warning-container px-3.5 py-3 text-xs text-on-warning-container">
                <Info className="mt-0.5 size-4 shrink-0" />
                <span>
                  Connected wallet is not an on-chain member of this vault.
                </span>
              </div>
            )}
            {address && memberStatus === "loading" && (
              <p className="text-xs text-muted-foreground">
                Verifying wallet membership on-chain...
              </p>
            )}
            {address && memberStatus === "error" && (
              <p role="alert" className="text-xs text-destructive">
                Membership verification failed
                {activeMemberResult?.error
                  ? `: ${activeMemberResult.error}`
                  : ". Refresh the page and try again."}
              </p>
            )}
            <div className="flex items-start gap-2 rounded-lg bg-info-container px-3 py-2.5 text-xs leading-relaxed text-on-info-container">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              <span>
                {threshold === null
                  ? "Checking the vault approval threshold..."
                  : `Requires ${threshold}-of-${vault.members.length} member approval. Your proposal counts as the first approval.`}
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
                <SummaryRow
                  label="Recipient"
                  value={
                    recipientValid ? formatAddress(trimmedRecipient, 6, 5) : "—"
                  }
                  mono={recipientValid}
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
                Connect member wallet
              </Button>
            ) : (
              <Button
                type="submit"
                size="lg"
                className="h-11 w-full rounded-lg text-sm font-semibold"
                disabled={memberStatus !== "member" || !parsedAmount}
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
                <DialogTitle>Review Withdrawal</DialogTitle>
                <DialogDescription>
                  Check the recipient and approval threshold before proposing
                  this withdrawal.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
                <SummaryRow label="Source Vault" value={vault.name} />
                <SummaryRow label="Asset" value={selectedAsset?.code ?? "—"} />
                <SummaryRow
                  label="Amount"
                  value={
                    parsedAmount && selectedAsset
                      ? `${formatTokenAmount(parsedAmount, selectedAsset.decimals)} ${selectedAsset.code}`
                      : "—"
                  }
                />
                <SummaryRow
                  label="Recipient"
                  value={
                    recipientValid ? formatAddress(trimmedRecipient, 6, 5) : "—"
                  }
                  mono={recipientValid}
                />
                <SummaryRow
                  label="Approval threshold"
                  value={`${threshold ?? "—"} of ${vault.members.length}`}
                />
                {hasEnforcedCap && maxWithdrawalAmount !== null && (
                  <SummaryRow
                    label="Policy cap"
                    value={formatTokenAmount(
                      maxWithdrawalAmount,
                      selectedAsset?.decimals
                    )}
                  />
                )}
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
                        ? "Submitting proposal..."
                        : "Confirm Withdrawal"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </VaultTransferShell>
  )
}

export default VaultWithdrawPage
