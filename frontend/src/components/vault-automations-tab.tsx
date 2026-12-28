import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { useAddress, useKitActions, useKitModals } from "@stellar-wallets-kit/react"
import type { WithdrawalAutomation } from "@astral/treasury-contract"
import {
  AlertCircle,
  CalendarClock,
  FastForward,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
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
  STELLAR_DECIMALS,
  formatAddress,
  formatIntervalSeconds,
  formatTokenAmount,
  formatTreasuryError,
  createTreasuryClient,
  fetchTreasuryAutomations,
  fetchTreasuryAutomationProposals,
  isUnlimitedWithdrawalCap,
  isValidStellarAccount,
  parseTokenAmount,
  type VaultAsset,
} from "@/lib/treasury"

const MIN_INTERVAL_SECONDS = 60
const MAX_INTERVAL_SECONDS = 31_536_000

const INTERVAL_PRESETS = [
  { label: "Every minute", value: 60 },
  { label: "Hourly", value: 3600 },
  { label: "Daily", value: 86_400 },
  { label: "Weekly", value: 604_800 },
  { label: "Every 30 days", value: 2_592_000 },
]

function formatCountdown(targetMs: number, nowMs: number): string {
  if (!Number.isFinite(targetMs)) return "Time unavailable"
  const remainingSeconds = Math.max(0, Math.ceil((targetMs - nowMs) / 1000))
  if (remainingSeconds === 0) return "Due now"
  const days = Math.floor(remainingSeconds / 86_400)
  const hours = Math.floor((remainingSeconds % 86_400) / 3_600)
  const minutes = Math.floor((remainingSeconds % 3_600) / 60)
  const seconds = remainingSeconds % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

export interface VaultAutomationsTabProps {
  contractId: string
  vaultName: string
  assets: VaultAsset[]
  onChainMembers: string[]
  threshold: number
  maxWithdrawalAmount: bigint | null
}

export function VaultAutomationsTab({
  contractId,
  vaultName,
  assets,
  onChainMembers,
  threshold,
  maxWithdrawalAmount,
}: VaultAutomationsTabProps) {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()

  const [activeGrants, setActiveGrants] = useState<WithdrawalAutomation[]>([])
  const [grantBudgets, setGrantBudgets] = useState<Record<number, bigint>>({})
  const [grantsLoading, setGrantsLoading] = useState(false)
  const [grantError, setGrantError] = useState<string | null>(null)
  const [grantActionId, setGrantActionId] = useState<number | null>(null)
  const [clockNow, setClockNow] = useState(() => Date.now())

  useEffect(() => {
    const intervalId = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [])

  // Create dialog state
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState("")
  const [assetId, setAssetId] = useState(assets[0]?.contractId ?? "")
  const [amountInput, setAmountInput] = useState("")
  const [totalBudgetInput, setTotalBudgetInput] = useState("")
  const [recipient, setRecipient] = useState("")
  const [intervalPreset, setIntervalPreset] = useState<string>("604800")
  const [customInterval, setCustomInterval] = useState("604800")
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)


  const isMember = !!address && onChainMembers.includes(address)
  const selectedAsset =
    assets.find((asset) => asset.contractId === assetId) ?? assets[0]
  const parsedAmount = useMemo(
    () => parseTokenAmount(amountInput, selectedAsset?.decimals),
    [amountInput, selectedAsset?.decimals]
  )
  const parsedTotalBudget = useMemo(
    () => parseTokenAmount(totalBudgetInput, selectedAsset?.decimals),
    [totalBudgetInput, selectedAsset?.decimals]
  )
  const intervalSeconds = useMemo(() => {
    const raw =
      intervalPreset === "custom" ? customInterval : intervalPreset
    const parsed = Number(raw)
    return Number.isInteger(parsed) ? parsed : NaN
  }, [customInterval, intervalPreset])

  const exceedsPolicyCap =
    parsedAmount !== null &&
    maxWithdrawalAmount !== null &&
    !isUnlimitedWithdrawalCap(maxWithdrawalAmount) &&
    parsedAmount > maxWithdrawalAmount

  const findAsset = useCallback(
    (tokenContractId: string) =>
      assets.find((asset) => asset.contractId === tokenContractId),
    [assets]
  )

  const refreshActiveGrants = useCallback(async () => {
    setGrantsLoading(true)
    setGrantError(null)
    try {
      const [grants, proposals] = await Promise.all([
        fetchTreasuryAutomations(contractId),
        fetchTreasuryAutomationProposals(contractId),
      ])
      setActiveGrants(grants)
      setGrantBudgets(
        Object.fromEntries(
          proposals.flatMap((proposal) =>
            proposal.automation_id == null
              ? []
              : [[proposal.automation_id, proposal.total_amount] as const]
          )
        )
      )
    } catch (caught) {
      setGrantError(
        caught instanceof Error
          ? caught.message
          : "Unable to load on-chain automations."
      )
    } finally {
      setGrantsLoading(false)
    }
  }, [contractId])

  useEffect(() => {
    void refreshActiveGrants()
    const refreshId = window.setInterval(() => void refreshActiveGrants(), 15_000)
    return () => window.clearInterval(refreshId)
  }, [refreshActiveGrants])

  async function handleExecuteGrant(automationId: number) {
    setGrantActionId(automationId)
    setGrantError(null)
    try {
      const client = createTreasuryClient({
        contractId,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.execute_automation({
        automation_id: automationId,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }
      const sent = await transaction.signAndSend()
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      await refreshActiveGrants()
    } catch (caught) {
      setGrantError(
        caught instanceof Error
          ? caught.message
          : "Unable to execute the on-chain automation."
      )
    } finally {
      setGrantActionId(null)
    }
  }

  async function handleCancelGrant(automationId: number) {
    if (!address) {
      setGrantError("Connect the member wallet that created this grant.")
      return
    }
    setGrantActionId(automationId)
    setGrantError(null)
    try {
      const client = createTreasuryClient({
        contractId,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.cancel_automation({
        member: address,
        automation_id: automationId,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }
      const sent = await transaction.signAndSend()
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      await refreshActiveGrants()
    } catch (caught) {
      setGrantError(
        caught instanceof Error
          ? caught.message
          : "Unable to cancel the on-chain automation."
      )
    } finally {
      setGrantActionId(null)
    }
  }

  function openCreateDialog() {
    setCreateError(null)
    setCreateOpen(true)
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCreateError(null)

    if (!address) {
      setCreateError("Connect an on-chain vault member wallet first.")
      return
    }
    if (!isMember) {
      setCreateError(
        "Only an on-chain vault member can be recorded as the intent owner."
      )
      return
    }
    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 80) {
      setCreateError("Enter a name between 1 and 80 characters.")
      return
    }
    if (!selectedAsset) {
      setCreateError("Select a supported asset.")
      return
    }
    if (!parsedAmount) {
      setCreateError(
        `Enter a positive amount with up to ${selectedAsset.decimals} decimal places.`
      )
      return
    }
    if (!parsedTotalBudget || parsedTotalBudget < parsedAmount) {
      setCreateError("Enter a total budget at least equal to the amount per run.")
      return
    }
    const trimmedRecipient = recipient.trim()
    if (!isValidStellarAccount(trimmedRecipient)) {
      setCreateError("Enter a valid Stellar recipient address (G...).")
      return
    }
    if (
      !Number.isInteger(intervalSeconds) ||
      intervalSeconds < MIN_INTERVAL_SECONDS ||
      intervalSeconds > MAX_INTERVAL_SECONDS
    ) {
      setCreateError(
        "Interval must be a whole number between 60 seconds (1 minute) and 31,536,000 seconds (1 year)."
      )
      return
    }
    setCreating(true)
    try {
      const client = createTreasuryClient({
        contractId,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.propose_automation({
        member: address,
        token: selectedAsset.contractId,
        to: trimmedRecipient,
        amount_per_run: parsedAmount,
        total_amount: parsedTotalBudget,
        interval_seconds: BigInt(intervalSeconds),
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }

      const sent = await transaction.signAndSend()
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }

      await refreshActiveGrants()
      setCreateOpen(false)
      setName("")
      setAmountInput("")
      setTotalBudgetInput("")
      setRecipient("")
    } catch (caught) {
      setCreateError(
        caught instanceof Error
          ? caught.message
          : "Unable to create recurring withdrawal intent."
      )
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Architecture notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-info-container px-4 py-3 text-xs leading-relaxed text-on-info-container">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          New grants require the connected member's proposal and the vault's
          {threshold}-of-{onChainMembers.length} approval quorum. Anyone can
          submit the permissionless keeper action when a grant is due; the
          contract enforces cadence, balance, and remaining budget.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-bold text-foreground">
              Active On-Chain Grants
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Finite, wallet-authorized recurring withdrawal permissions.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshActiveGrants()}
            disabled={grantsLoading}
            className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
          >
            <RefreshCw className={grantsLoading ? "size-3.5 animate-spin" : "size-3.5"} />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={openCreateDialog}
            disabled={!address || !isMember}
            className="h-8 rounded-lg px-3.5 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            New Automation
          </Button>
        </div>

        {grantError && (
          <Alert variant="destructive" className="mt-3">
            <AlertTitle>Automation error</AlertTitle>
            <AlertDescription>{grantError}</AlertDescription>
          </Alert>
        )}

        {activeGrants.length === 0 ? (
          <Empty className="mt-4 min-h-24 rounded-lg border border-dashed px-4 py-5">
            <EmptyHeader className="gap-1">
              <EmptyTitle className="text-xs font-normal text-muted-foreground">
                {grantsLoading ? "Loading on-chain grants..." : "No on-chain grants have been created."}
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="mt-4 grid gap-3">
            {activeGrants.map((grant) => {
              const asset = findAsset(grant.token)
              const decimals = asset?.decimals ?? STELLAR_DECIMALS
              const dueAt = new Date(Number(grant.next_run_at) * 1000)
              const totalBudget = grantBudgets[grant.id]
              const paidAmount = totalBudget === undefined
                ? null
                : totalBudget > grant.remaining_amount
                  ? totalBudget - grant.remaining_amount
                  : 0n
              const busy = grantActionId === grant.id
              return (
                <article
                  key={grant.id}
                  className="rounded-xl border border-border bg-card p-4 shadow-xs transition-shadow hover:shadow-sm sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-low">
                        {asset ? <AssetIcon code={asset.code} className="size-6 text-xs" /> : <CalendarClock className="size-5 text-muted-foreground" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading text-sm font-semibold text-foreground">
                            Recurring Grant #{grant.id}
                          </h3>
                          <Badge className={grant.enabled
                            ? "h-5 rounded-md border-transparent bg-success-container px-2 text-[11px] font-semibold text-on-success-container"
                            : "h-5 rounded-md border-transparent bg-surface-container px-2 text-[11px] font-semibold text-muted-foreground"}>
                            {grant.enabled ? "Enabled" : "Paused"}
                          </Badge>
                        </div>
                        <div className="mt-1.5 text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground tabular-nums">{formatTokenAmount(grant.amount_per_run, decimals)} {asset?.code ?? "TOKEN"}</span>
                          {" per run · "}{formatIntervalSeconds(Number(grant.interval_seconds))}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {formatTokenAmount(grant.remaining_amount, decimals)} remaining
                          <span aria-hidden="true"> · </span>
                          Recipient <span className="font-mono">{formatAddress(grant.to, 5, 4)}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {paidAmount === null
                            ? "Paid to date unavailable"
                            : <><span className="font-semibold text-foreground tabular-nums">{formatTokenAmount(paidAmount, decimals)} {asset?.code ?? "TOKEN"}</span> paid of {formatTokenAmount(totalBudget, decimals)} total</>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <div className="min-w-36 rounded-lg border border-info/15 bg-info-container/50 px-3 py-2 text-center">
                        <div className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">Next run</div>
                        <div className="mt-0.5 font-heading text-sm font-bold text-foreground tabular-nums">
                          {grant.enabled
                            ? formatCountdown(dueAt.getTime(), clockNow)
                            : "Paused"}
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">{dueAt.toLocaleString()}</div>
                      </div>
                    {grant.enabled && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleExecuteGrant(grant.id)}
                        disabled={busy}
                        className="h-8 rounded-lg px-3 text-xs font-semibold"
                      >
                        {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <FastForward className="size-3.5" />}
                        Execute
                      </Button>
                    )}
                    {grant.enabled && grant.created_by === address && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleCancelGrant(grant.id)}
                        disabled={busy}
                        className="h-8 rounded-lg px-3 text-xs font-semibold"
                      >
                        Cancel
                      </Button>
                    )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Create Automation Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!creating) setCreateOpen(open)
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">
              New Recurring Intent
            </DialogTitle>
            <DialogDescription>
              Schedule a recurring withdrawal intent for {vaultName}. Members
              still sign and execute proposals on-chain.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="auto-name">Intent name</Label>
              <Input
                id="auto-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder="Weekly contributor stipend"
                disabled={creating}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="auto-asset">Asset</Label>
                <Select
                  value={assetId}
                  onValueChange={(value) => value && setAssetId(value)}
                >
                  <SelectTrigger id="auto-asset" className="w-full">
                    {selectedAsset && <AssetIcon code={selectedAsset.code} />}
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {assets.map((asset) => (
                      <SelectItem
                        key={asset.contractId}
                        value={asset.contractId}
                      >
                        {asset.code} — {asset.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auto-amount">Amount</Label>
                <Input
                  id="auto-amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  value={amountInput}
                  onChange={(event) => setAmountInput(event.target.value)}
                  className="tabular-nums"
                  disabled={creating}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="auto-budget">Finite total budget</Label>
              <Input
                id="auto-budget"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={totalBudgetInput}
                onChange={(event) => setTotalBudgetInput(event.target.value)}
                className="tabular-nums"
                disabled={creating}
              />
              <p className="text-xs text-muted-foreground">
                The grant stops when this remaining budget reaches zero.
              </p>
            </div>

            {exceedsPolicyCap && maxWithdrawalAmount !== null && selectedAsset && (
              <div className="flex items-start gap-2 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  This amount exceeds the current on-chain withdrawal cap of{" "}
                  {formatTokenAmount(
                    maxWithdrawalAmount,
                    selectedAsset.decimals
                  )}
                  . Proposals created from this intent will be rejected until
                  the cap is raised.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="auto-recipient">Recipient address</Label>
              <Input
                id="auto-recipient"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                placeholder="G..."
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
                disabled={creating}
              />
            </div>

            <div className="space-y-1.5">
              <div className="space-y-1.5">
                <Label htmlFor="auto-interval">Cadence</Label>
                <Select
                  value={intervalPreset}
                  onValueChange={(value) => {
                    if (!value) return
                    setIntervalPreset(value)
                    if (value !== "custom") {
                      setCustomInterval(value)
                    }
                  }}
                  disabled={creating}
                >
                  <SelectTrigger id="auto-interval" className="h-9 w-full bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                  {INTERVAL_PRESETS.map((preset) => (
                    <SelectItem key={preset.value} value={String(preset.value)}>
                      {preset.label}
                    </SelectItem>
                  ))}
                    <SelectItem value="custom">Custom (seconds)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {intervalPreset === "custom" && (
              <div className="space-y-1.5">
                <Label htmlFor="auto-custom-interval">
                  Interval seconds (60 – 31,536,000)
                </Label>
                <Input
                  id="auto-custom-interval"
                  type="number"
                  min={MIN_INTERVAL_SECONDS}
                  max={MAX_INTERVAL_SECONDS}
                  step={1}
                  value={customInterval}
                  onChange={(event) => setCustomInterval(event.target.value)}
                  disabled={creating}
                  className="tabular-nums"
                />
              </div>
            )}

            {/* Structured preview */}
            <div className="space-y-1.5 rounded-lg border border-border bg-surface-container-low/60 p-3 text-xs">
              <div className="font-semibold text-foreground">
                Intent preview
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Owner (on-chain check)</span>
                <span className="font-mono text-foreground">
                  {address ? formatAddress(address, 6, 4) : "Not connected"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Raw amount</span>
                <span className="font-mono text-foreground tabular-nums">
                  {parsedAmount ? parsedAmount.toString() : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Schedule</span>
                <span className="text-foreground">
                  {Number.isInteger(intervalSeconds) &&
                  intervalSeconds >= MIN_INTERVAL_SECONDS &&
                  intervalSeconds <= MAX_INTERVAL_SECONDS
                    ? formatIntervalSeconds(intervalSeconds)
                    : "Invalid interval"}
                </span>
              </div>
            </div>

            {!address && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => void authModal().catch(() => {})}
              >
                <Wallet className="size-4" />
                Connect member wallet
              </Button>
            )}

            {address && !isMember && (
              <p role="alert" className="text-xs text-destructive">
                Connected wallet is not an on-chain member of this vault. The
                backend verifies <span className="font-mono">is_member</span>{" "}
                before creating the intent.
              </p>
            )}

            {createError && (
              <p role="alert" className="text-xs text-destructive">
                {createError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creating || !address || !isMember}
              >
                {creating && <LoaderCircle className="size-4 animate-spin" />}
                {creating ? "Creating..." : "Create Intent"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>


    </div>
  )
}
