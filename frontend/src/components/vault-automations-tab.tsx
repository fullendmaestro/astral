import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { useAddress, useKitActions, useKitModals } from "@stellar-wallets-kit/react"
import type { WithdrawalAutomation } from "@astral/treasury-contract"
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FastForward,
  Info,
  KeyRound,
  LoaderCircle,
  Lock,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { CopyButton } from "@/components/copy-button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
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
  formatRawTokenInput,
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
import {
  advanceAutomationIntent,
  createAutomationIntent,
  fetchDueAutomations,
  type AutomationIntent,
  type VaultMember,
} from "@/lib/vault-api"

const MIN_INTERVAL_SECONDS = 60
const MAX_INTERVAL_SECONDS = 31_536_000

const INTERVAL_PRESETS = [
  { label: "Every minute", value: 60 },
  { label: "Hourly", value: 3600 },
  { label: "Daily", value: 86_400 },
  { label: "Weekly", value: 604_800 },
  { label: "Every 30 days", value: 2_592_000 },
]

function toLocalDateTimeInput(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

function formatDateTime(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed)
}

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

function computeNextRunIso(currentNextRunAt: string, intervalSeconds: number) {
  const currentMs = Date.parse(currentNextRunAt)
  const baseMs =
    Number.isFinite(currentMs) && currentMs > Date.now()
      ? currentMs
      : Date.now()
  return new Date(baseMs + intervalSeconds * 1000).toISOString()
}

export interface VaultAutomationsTabProps {
  contractId: string
  vaultName: string
  assets: VaultAsset[]
  members: VaultMember[]
  onChainMembers: string[]
  threshold: number
  maxWithdrawalAmount: bigint | null
}

export function VaultAutomationsTab({
  contractId,
  vaultName,
  assets,
  members,
  onChainMembers,
  threshold,
  maxWithdrawalAmount,
}: VaultAutomationsTabProps) {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()

  // Session-only operator key — kept strictly in memory, never persisted.
  const [keyDraft, setKeyDraft] = useState("")
  const [operatorKey, setOperatorKey] = useState<string | null>(null)
  const [unlocking, setUnlocking] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  const [dueIntents, setDueIntents] = useState<AutomationIntent[]>([])
  const [activeGrants, setActiveGrants] = useState<WithdrawalAutomation[]>([])
  const [grantBudgets, setGrantBudgets] = useState<Record<number, bigint>>({})
  const [grantsLoading, setGrantsLoading] = useState(false)
  const [grantError, setGrantError] = useState<string | null>(null)
  const [grantActionId, setGrantActionId] = useState<number | null>(null)
  const [sessionUpdates, setSessionUpdates] = useState<
    Array<{ action: "created" | "advanced"; intent: AutomationIntent }>
  >([])
  const [scope, setScope] = useState<"vault" | "all">("vault")
  const [expandedId, setExpandedId] = useState<string | null>(null)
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

  // Advance dialog state
  const [advancingIntent, setAdvancingIntent] =
    useState<AutomationIntent | null>(null)
  const [advanceDateInput, setAdvanceDateInput] = useState("")
  const [advanceError, setAdvanceError] = useState<string | null>(null)
  const [advancing, setAdvancing] = useState(false)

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

  const visibleIntents = useMemo(
    () =>
      scope === "all"
        ? dueIntents
        : dueIntents.filter((intent) => intent.contract_id === contractId),
    [contractId, dueIntents, scope]
  )

  const vaultDueCount = useMemo(
    () =>
      dueIntents.filter((intent) => intent.contract_id === contractId).length,
    [contractId, dueIntents]
  )

  const findAsset = useCallback(
    (tokenContractId: string) =>
      assets.find((asset) => asset.contractId === tokenContractId),
    [assets]
  )

  const findMemberName = useCallback(
    (memberAddress: string) =>
      members.find((member) => member.address === memberAddress)?.name,
    [members]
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

  const loadDue = useCallback(async (key: string) => {
    const items = await fetchDueAutomations(key)
    setDueIntents(items)
    setExpandedId((current) =>
      current && items.some((item) => item.id === current) ? current : null
    )
    return items
  }, [])

  async function handleUnlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = keyDraft.trim()
    if (!trimmed) {
      setAuthError("Enter the backend automation API key to load due intents.")
      return
    }
    setUnlocking(true)
    setAuthError(null)
    try {
      await loadDue(trimmed)
      setOperatorKey(trimmed)
      setKeyDraft("")
    } catch (caught) {
      setAuthError(
        caught instanceof Error
          ? caught.message
          : "Unable to authenticate with the automation API."
      )
    } finally {
      setUnlocking(false)
    }
  }

  function handleLock() {
    setOperatorKey(null)
    setKeyDraft("")
    setDueIntents([])
    setSessionUpdates([])
    setAuthError(null)
    setExpandedId(null)
  }

  async function handleRefresh() {
    if (!operatorKey) return
    setRefreshing(true)
    setAuthError(null)
    try {
      await loadDue(operatorKey)
    } catch (caught) {
      setAuthError(
        caught instanceof Error
          ? caught.message
          : "Unable to refresh due intents."
      )
    } finally {
      setRefreshing(false)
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

      const proposalId = sent.result.unwrap()
      const proposal = (await client.get_automation_proposal({ proposal_id: proposalId })).result.unwrap()
      if (proposal.automation_id !== null && proposal.automation_id !== undefined) {
        try {
          if (operatorKey) {
            const grant = (await client.get_automation({ automation_id: proposal.automation_id })).result.unwrap()
            await createAutomationIntent(operatorKey, {
              contractId,
              automationId: proposal.automation_id,
              name: trimmedName,
              token: proposal.token,
              recipient: proposal.to,
              amount: proposal.amount_per_run.toString(),
              intervalSeconds: Number(proposal.interval_seconds),
              nextRunAt: new Date(Number(grant.next_run_at) * 1000).toISOString(),
              createdBy: proposal.created_by,
            })
          }
        } catch {
          // On-chain approval is authoritative; registry metadata is optional.
        }
      }
      await refreshActiveGrants()
      setCreateOpen(false)
      setName("")
      setAmountInput("")
      setTotalBudgetInput("")
      setRecipient("")
      if (operatorKey) await loadDue(operatorKey)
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

  function openAdvanceDialog(intent: AutomationIntent) {
    setAdvanceError(null)
    setAdvancingIntent(intent)
    const suggested = computeNextRunIso(
      intent.next_run_at,
      intent.interval_seconds
    )
    setAdvanceDateInput(toLocalDateTimeInput(new Date(suggested)))
  }

  async function handleAdvanceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!operatorKey || !advancingIntent) return
    setAdvanceError(null)

    const parsedNextRun = new Date(advanceDateInput)
    if (
      Number.isNaN(parsedNextRun.getTime()) ||
      parsedNextRun.getTime() <= Date.now()
    ) {
      setAdvanceError("Choose a future next run date and time.")
      return
    }

    setAdvancing(true)
    try {
      const updated = await advanceAutomationIntent(
        operatorKey,
        advancingIntent.id,
        parsedNextRun.toISOString()
      )
      setSessionUpdates((current) => [
        { action: "advanced", intent: updated },
        ...current,
      ])
      setDueIntents((current) =>
        current.filter((item) => item.id !== advancingIntent.id)
      )
      setAdvancingIntent(null)
    } catch (caught) {
      setAdvanceError(
        caught instanceof Error
          ? caught.message
          : "Unable to advance automation intent."
      )
    } finally {
      setAdvancing(false)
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

      {/* Operator session bar */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
        {!operatorKey ? (
          <form
            onSubmit={handleUnlock}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <Label
                htmlFor="automation-operator-key"
                className="inline-flex items-center gap-1.5"
              >
                <KeyRound className="size-3.5 text-muted-foreground" />
                Operator API key
              </Label>
              <Input
                id="automation-operator-key"
                type="password"
                autoComplete="off"
                placeholder="Paste AUTOMATION_API_KEY for this session..."
                value={keyDraft}
                onChange={(event) => setKeyDraft(event.target.value)}
                disabled={unlocking}
              />
              <p className="text-xs text-muted-foreground">
                Held in browser memory for this view only and never saved to
                local storage or bundled in the frontend.
              </p>
            </div>
            <Button
              type="submit"
              disabled={unlocking || !keyDraft.trim()}
              className="h-9 shrink-0 px-4 font-semibold"
            >
              {unlocking ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <CalendarClock className="size-4" />
              )}
              {unlocking ? "Loading..." : "Load Due Intents"}
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-success-container text-on-success-container">
                <CheckCircle2 className="size-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-foreground">
                  Operator session active
                </div>
                <p className="text-xs text-muted-foreground">
                  Showing due intents from{" "}
                  <span className="font-mono">GET /api/automations/due</span>.
                  Scheduled intents appear once{" "}
                  <span className="font-mono">next_run_at</span> arrives.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLock}
              className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
            >
              <Lock className="size-3.5" />
              Clear Key
            </Button>
          </div>
        )}

        {authError && (
          <Alert variant="destructive" className="mt-3">
            <AlertTitle>Automation API error</AlertTitle>
            <AlertDescription>{authError}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Due Recurring Intents Header & Table */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
              Due Recurring Intents
            </h2>
            {operatorKey && (
              <Badge className="h-5 rounded-full border-transparent bg-surface-container px-2 text-[11px] font-semibold text-foreground tabular-nums">
                {visibleIntents.length}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {operatorKey && (
              <div
                role="tablist"
                aria-label="Automation scope"
                className="flex items-center gap-1"
              >
                <button
                  role="tab"
                  type="button"
                  aria-selected={scope === "vault"}
                  onClick={() => setScope("vault")}
                  className={
                    scope === "vault"
                      ? "rounded-lg border border-primary bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                      : "rounded-lg border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-container-low hover:text-foreground"
                  }
                >
                  This vault ({vaultDueCount})
                </button>
                <button
                  role="tab"
                  type="button"
                  aria-selected={scope === "all"}
                  onClick={() => setScope("all")}
                  className={
                    scope === "all"
                      ? "rounded-lg border border-primary bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                      : "rounded-lg border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-surface-container-low hover:text-foreground"
                  }
                >
                  All due ({dueIntents.length})
                </button>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void handleRefresh()}
              disabled={!operatorKey || refreshing}
              aria-label="Refresh due automations"
              title="Refresh due automations"
              className="size-8 rounded-lg bg-card"
            >
              <RefreshCw
                className={refreshing ? "size-3.5 animate-spin" : "size-3.5"}
              />
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openCreateDialog}
              className="h-8 rounded-lg px-3.5 text-xs font-semibold"
            >
              <Plus className="size-3.5" />
              New Automation
            </Button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {!operatorKey ? (
            <div className="flex min-h-44 flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-surface-container-low">
                <CalendarClock className="size-5 text-muted-foreground" />
              </div>
              <h3 className="font-heading text-sm font-semibold text-foreground">
                Operator key required to inspect due intents
              </h3>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                The backend requires{" "}
                <span className="font-mono">x-automation-api-key</span> to read
                the due feed, create new recurring intents, or advance handled
                schedules.
              </p>
            </div>
          ) : visibleIntents.length === 0 ? (
            <Empty className="min-h-44 rounded-none border-0 px-6 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon"><CalendarClock /></EmptyMedia>
                <EmptyTitle>No due automations</EmptyTitle>
                <EmptyDescription className="text-xs">
                {scope === "vault"
                  ? `No enabled recurring intents for ${vaultName} are due right now.`
                  : "No enabled recurring intents on this network are due right now."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-container-low">
                    <th className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Intent
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Amount
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Recipient
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Cadence
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Next Run
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </th>
                    <th className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleIntents.map((intent) => {
                    const asset = findAsset(intent.token)
                    const decimals = asset?.decimals ?? STELLAR_DECIMALS
                    const code = asset?.code ?? formatAddress(intent.token, 4, 4)
                    const rawBigInt = /^\d+$/.test(intent.amount)
                      ? BigInt(intent.amount)
                      : null
                    const isSameVault = intent.contract_id === contractId
                    const overCap =
                      isSameVault &&
                      rawBigInt !== null &&
                      maxWithdrawalAmount !== null &&
                      !isUnlimitedWithdrawalCap(maxWithdrawalAmount) &&
                      rawBigInt > maxWithdrawalAmount
                    const isExpanded = expandedId === intent.id
                    const creatorName = findMemberName(intent.created_by)
                    const withdrawHref = `/vaults/${intent.contract_id}/withdraw?token=${encodeURIComponent(intent.token)}&recipient=${encodeURIComponent(intent.recipient)}&amount=${encodeURIComponent(formatRawTokenInput(intent.amount, decimals))}`

                    return (
                      <Fragment key={intent.id}>
                        <tr
                          onClick={() =>
                            setExpandedId((current) =>
                              current === intent.id ? null : intent.id
                            )
                          }
                          className="cursor-pointer transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
                        >
                          <td className="px-5 py-3.5 align-middle">
                            <div className="flex items-center gap-2">
                              {isExpanded ? (
                                <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                              )}
                              <div className="min-w-0">
                                <div className="truncate font-heading text-sm font-semibold text-foreground">
                                  {intent.name}
                                </div>
                                <div className="font-mono text-[11px] text-muted-foreground">
                                  {intent.id.slice(0, 8)}...
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-2">
                              {asset && (
                                <AssetIcon
                                  code={asset.code}
                                  className="size-5 text-[10px]"
                                />
                              )}
                              <span className="font-heading text-sm font-semibold text-foreground tabular-nums">
                                {rawBigInt !== null
                                  ? formatTokenAmount(rawBigInt, decimals)
                                  : intent.amount}{" "}
                                <span className="text-xs font-medium text-muted-foreground">
                                  {code}
                                </span>
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle font-mono text-xs text-muted-foreground">
                            {formatAddress(intent.recipient, 4, 4)}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-xs text-foreground">
                            {formatIntervalSeconds(intent.interval_seconds)}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-xs text-muted-foreground tabular-nums">
                            {formatDateTime(intent.next_run_at)}
                            <div className="mt-1 font-semibold text-foreground">
                              {formatCountdown(Date.parse(intent.next_run_at), clockNow)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-middle">
                            <Badge className="h-6 rounded-md border-transparent bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container">
                              Due
                            </Badge>
                          </td>
                          <td
                            className="px-5 py-3.5 text-right align-middle"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 rounded-lg bg-card px-2.5 text-xs font-semibold"
                                render={<Link to={withdrawHref} />}
                              >
                                Propose
                                <ArrowRight className="size-3" />
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => openAdvanceDialog(intent)}
                                className="h-8 rounded-lg px-2.5 text-xs font-semibold"
                              >
                                <FastForward className="size-3" />
                                Advance
                              </Button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td
                              colSpan={7}
                              className="bg-surface-container-low/75 px-8 py-4"
                            >
                              <div className="grid gap-4 md:grid-cols-2">
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                    Vault Contract
                                  </div>
                                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                                    {formatAddress(intent.contract_id, 6, 4)}
                                    <CopyButton
                                      value={intent.contract_id}
                                      label="Copy vault contract ID"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                    Owner (Member)
                                  </div>
                                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                                    {creatorName && (
                                      <span className="font-sans font-medium">
                                        {creatorName}
                                      </span>
                                    )}
                                    {formatAddress(intent.created_by, 6, 4)}
                                    <CopyButton
                                      value={intent.created_by}
                                      label="Copy owner address"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                    Raw Smallest-Unit Amount
                                  </div>
                                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground tabular-nums">
                                    {intent.amount}
                                    <CopyButton
                                      value={intent.amount}
                                      label="Copy raw intent amount"
                                    />
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                    Policy Check
                                  </div>
                                  <div className="mt-1">
                                    {!isSameVault ? (
                                      <span className="text-xs text-muted-foreground">
                                        Open that vault to check its cap
                                      </span>
                                    ) : maxWithdrawalAmount === null ? (
                                      <span className="text-xs text-muted-foreground">
                                        Cap unavailable for this vault
                                      </span>
                                    ) : overCap ? (
                                      <Badge className="h-5 rounded-md border-transparent bg-error-container px-2 text-[11px] font-semibold text-on-error-container">
                                        Exceeds cap (
                                        {formatTokenAmount(
                                          maxWithdrawalAmount,
                                          decimals
                                        )}
                                        )
                                      </Badge>
                                    ) : (
                                      <Badge className="h-5 rounded-md border-transparent bg-success-container px-2 text-[11px] font-semibold text-on-success-container">
                                        Within cap
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Session updates confirmation list */}
      {sessionUpdates.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="font-heading text-sm font-bold text-foreground">
            Recent Session Updates
          </h3>
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <ul className="divide-y divide-border">
              {sessionUpdates.map((entry, index) => {
                const asset = findAsset(entry.intent.token)
                const decimals = asset?.decimals ?? STELLAR_DECIMALS
                const code = asset?.code ?? formatAddress(entry.intent.token)
                const rawBigInt = /^\d+$/.test(entry.intent.amount)
                  ? BigInt(entry.intent.amount)
                  : null
                return (
                  <li
                    key={`${entry.action}-${entry.intent.id}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <Badge
                        className={
                          entry.action === "created"
                            ? "h-5 rounded-md border-transparent bg-info-container px-2 text-[11px] font-semibold text-on-info-container"
                            : "h-5 rounded-md border-transparent bg-success-container px-2 text-[11px] font-semibold text-on-success-container"
                        }
                      >
                        {entry.action === "created" ? "Created" : "Advanced"}
                      </Badge>
                      <span className="font-semibold text-foreground">
                        {entry.intent.name}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {rawBigInt !== null
                          ? formatTokenAmount(rawBigInt, decimals)
                          : entry.intent.amount}{" "}
                        {code}
                      </span>
                    </div>
                    <span className="text-muted-foreground tabular-nums">
                      Next run: {formatDateTime(entry.intent.next_run_at)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}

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

      {/* Advance Intent Dialog */}
      <Dialog
        open={advancingIntent !== null}
        onOpenChange={(open) => {
          if (!advancing && !open) setAdvancingIntent(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">
              Advance Recurring Intent
            </DialogTitle>
            <DialogDescription>
              Move{" "}
              <span className="font-semibold text-foreground">
                {advancingIntent?.name}
              </span>{" "}
              forward after handling this cycle. This does not submit an
              on-chain transaction.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAdvanceSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="advance-next-run">Next run (must be future)</Label>
              <Input
                id="advance-next-run"
                type="datetime-local"
                value={advanceDateInput}
                onChange={(event) => setAdvanceDateInput(event.target.value)}
                disabled={advancing}
              />
              {advancingIntent && (
                <p className="text-xs text-muted-foreground">
                  Suggested based on{" "}
                  {formatIntervalSeconds(
                    advancingIntent.interval_seconds
                  ).toLowerCase()}
                  .
                </p>
              )}
            </div>

            {advanceError && (
              <p role="alert" className="text-xs text-destructive">
                {advanceError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={advancing}
                onClick={() => setAdvancingIntent(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={advancing}>
                {advancing && <LoaderCircle className="size-4 animate-spin" />}
                {advancing ? "Advancing..." : "Confirm Advance"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
