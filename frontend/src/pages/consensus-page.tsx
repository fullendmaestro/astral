import { Fragment, useCallback, useEffect, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  useAddress,
  useKitActions,
  useKitModals,
} from "@stellar-wallets-kit/react"
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  Plus,
  RefreshCw,
  Scale,
} from "lucide-react"

import { useConsensusCount } from "@/components/consensus-count-context"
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  createTreasuryClient,
  fetchTreasuryAutomationProposals,
  fetchTreasuryProposals,
  formatAddress,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"
import { cn } from "@/lib/utils"
import type { AutomationProposal, WithdrawalProposal } from "@astral/treasury-contract"

type ProposalRecord = {
  vault: VaultRecord
  proposal: WithdrawalProposal
  threshold: number
}

type AutomationProposalRecord = {
  vault: VaultRecord
  proposal: AutomationProposal
  threshold: number
}

type ConsensusRecord =
  | { kind: "withdrawal"; record: ProposalRecord }
  | { kind: "automation"; record: AutomationProposalRecord }

type QueueTab = "queue" | "history"

function recordKey(record: ProposalRecord): string {
  return `${record.vault.contract_id}:${record.proposal.id}`
}

function automationRecordKey(record: AutomationProposalRecord): string {
  return `${record.vault.contract_id}:automation:${record.proposal.id}`
}

function consensusRecordKey(item: ConsensusRecord): string {
  return item.kind === "withdrawal"
    ? recordKey(item.record)
    : automationRecordKey(item.record)
}

export function ConsensusPage() {
  const navigate = useNavigate()
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()
  const { setPendingCount } = useConsensusCount()
  const config = useMemo(() => getTreasuryConfig(), [])

  const [vaults, setVaults] = useState<VaultRecord[]>([])
  const [records, setRecords] = useState<ProposalRecord[]>([])
  const [automationRecords, setAutomationRecords] = useState<AutomationProposalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [lastTxHash, setLastTxHash] = useState<string | null>(null)
  const [tab, setTab] = useState<QueueTab>("queue")
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  const load = useCallback(async () => {
    try {
      const registry = await fetchVaultRegistry()
      const registryVaults = address
        ? (
            await Promise.all(
              registry.map(async (vault) => {
                const client = createTreasuryClient({ contractId: vault.contract_id })
                const currentMembers = await client.get_members()
                return currentMembers.result.includes(address) ? vault : null
              })
            )
          ).filter((vault): vault is VaultRecord => vault !== null)
        : []
      setVaults(registryVaults)
      const nextRecords = await Promise.all(
        registryVaults.map(async (vault) => {
          const client = createTreasuryClient({ contractId: vault.contract_id })
          const [threshold, proposals, automationProposals] = await Promise.all([
            client.get_threshold(),
            fetchTreasuryProposals(vault.contract_id),
            fetchTreasuryAutomationProposals(vault.contract_id),
          ])
          return {
            withdrawals: proposals.map((proposal) => ({
              vault,
              proposal,
              threshold: threshold.result,
            })),
            automations: automationProposals.map((proposal) => ({
              vault,
              proposal,
              threshold: threshold.result,
            })),
          }
        })
      )
      const flattened = nextRecords.flatMap((records) => records.withdrawals)
        .sort((left, right) => right.proposal.id - left.proposal.id)
      const flattenedAutomations = nextRecords
        .flatMap((records) => records.automations)
        .sort((left, right) => right.proposal.id - left.proposal.id)
      setRecords(flattened)
      setAutomationRecords(flattenedAutomations)
      const nextPending = flattened.filter((r) => !r.proposal.executed)
      const pendingAutomations = flattenedAutomations.filter(
        (record) => record.proposal.automation_id == null
      )
      setPendingCount(nextPending.length + pendingAutomations.length)
      setExpandedKey((current) => {
        if (current && (
          flattened.some((r) => recordKey(r) === current) ||
          flattenedAutomations.some((r) => automationRecordKey(r) === current)
        )) {
          return current
        }
        return nextPending[0]
          ? recordKey(nextPending[0])
          : pendingAutomations[0]
            ? automationRecordKey(pendingAutomations[0])
            : null
      })
      setError(null)
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load withdrawal proposals."
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [address, setPendingCount])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [load])

  function refresh() {
    setRefreshing(true)
    void load()
  }

  function handleNewProposalClick() {
    if (vaults.length === 0) {
      navigate("/vaults/new")
      return
    }
    if (vaults.length === 1) {
      navigate(`/vaults/${vaults[0].contract_id}/withdraw`)
      return
    }
    setPickerOpen(true)
  }

  async function approve(record: ProposalRecord) {
    if (!address) {
      await authModal()
      return
    }
    const key = recordKey(record)
    setBusyId(key)
    setActionError(null)
    setLastTxHash(null)
    try {
      const client = createTreasuryClient({
        contractId: record.vault.contract_id,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.approve_withdrawal({
        member: address,
        proposal_id: record.proposal.id,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }
      const sent = await transaction.signAndSend()
      if (sent.sendTransactionResponse?.hash) {
        setLastTxHash(sent.sendTransactionResponse.hash)
      }
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      const executed = sent.result.unwrap()
      setRecords((current) => {
        const updated = current.map((item) =>
          item.vault.contract_id === record.vault.contract_id &&
          item.proposal.id === record.proposal.id
            ? {
                ...item,
                proposal: {
                  ...item.proposal,
                  approvals: [...item.proposal.approvals, address],
                  executed,
                },
              }
            : item
        )
        setPendingCount(
          updated.filter((item) => !item.proposal.executed).length +
            pendingAutomations.length
        )
        return updated
      })
    } catch (caught) {
      setActionError(formatTreasuryError(caught))
    } finally {
      setBusyId(null)
    }
  }

  async function execute(record: ProposalRecord) {
    if (!address) {
      await authModal()
      return
    }
    const key = recordKey(record)
    setBusyId(key)
    setActionError(null)
    setLastTxHash(null)
    try {
      const client = createTreasuryClient({
        contractId: record.vault.contract_id,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.execute_withdrawal({
        member: address,
        proposal_id: record.proposal.id,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }
      const sent = await transaction.signAndSend()
      if (sent.sendTransactionResponse?.hash) {
        setLastTxHash(sent.sendTransactionResponse.hash)
      }
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      setRecords((current) => {
        const updated = current.map((item) =>
          item.vault.contract_id === record.vault.contract_id &&
          item.proposal.id === record.proposal.id
            ? { ...item, proposal: { ...item.proposal, executed: true } }
            : item
        )
        setPendingCount(
          updated.filter((item) => !item.proposal.executed).length +
            pendingAutomations.length
        )
        return updated
      })
    } catch (caught) {
      setActionError(formatTreasuryError(caught))
    } finally {
      setBusyId(null)
    }
  }

  async function approveAutomation(record: AutomationProposalRecord) {
    if (!address) {
      await authModal()
      return
    }
    const key = automationRecordKey(record)
    setBusyId(key)
    setActionError(null)
    setLastTxHash(null)
    try {
      const client = createTreasuryClient({
        contractId: record.vault.contract_id,
        publicKey: address,
        signTransaction,
      })
      const transaction = await client.approve_automation({
        member: address,
        proposal_id: record.proposal.id,
      })
      if (transaction.result.isErr()) {
        throw new Error(formatTreasuryError(transaction.result.unwrapErr()))
      }
      const sent = await transaction.signAndSend()
      if (sent.sendTransactionResponse?.hash) {
        setLastTxHash(sent.sendTransactionResponse.hash)
      }
      if (sent.result.isErr()) {
        throw new Error(formatTreasuryError(sent.result.unwrapErr()))
      }
      await load()
    } catch (caught) {
      setActionError(formatTreasuryError(caught))
    } finally {
      setBusyId(null)
    }
  }

  const pending = records.filter((record) => !record.proposal.executed)
  const pendingAutomations = automationRecords.filter(
    (record) => record.proposal.automation_id == null
  )
  const totalPending = pending.length + pendingAutomations.length
  const history = records.filter((record) => record.proposal.executed)
  const activatedAutomations = automationRecords.filter(
    (record) => record.proposal.automation_id != null
  )
  const queueRecords: ConsensusRecord[] = [
    ...pending.map((record) => ({ kind: "withdrawal" as const, record })),
    ...pendingAutomations.map((record) => ({ kind: "automation" as const, record })),
  ]
  const historyRecords: ConsensusRecord[] = [
    ...history.map((record) => ({ kind: "withdrawal" as const, record })),
    ...activatedAutomations.map((record) => ({ kind: "automation" as const, record })),
  ]
  const visibleRecords = tab === "queue" ? queueRecords : historyRecords
  const networkLabel =
    config.network === "testnet" ? "Stellar Testnet" : "Stellar Mainnet"

  return (
    <section className="flex w-full flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Consensus
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Collaborative Financial Decisions · {totalPending} pending on{" "}
            {networkLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={refresh}
            disabled={loading || refreshing}
            aria-label="Refresh proposals"
            title="Refresh proposals"
            className="size-9 bg-card"
          >
            <RefreshCw
              className={refreshing ? "size-4 animate-spin" : "size-4"}
            />
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={handleNewProposalClick}
            className="px-4 font-semibold"
          >
            <Plus className="size-4" />
            New Proposal
          </Button>
        </div>
      </div>

      {(error || actionError) && (
        <Alert variant="destructive">
          <AlertTitle>
            {error ? "Proposal data unavailable" : "Transaction failed"}
          </AlertTitle>
          <AlertDescription>{error ?? actionError}</AlertDescription>
        </Alert>
      )}

      {lastTxHash && (
        <Alert>
          <AlertTitle>Approval transaction confirmed</AlertTitle>
          <AlertDescription>
            <a
              className="inline-flex items-center gap-1 font-mono text-info hover:underline"
              href={getExplorerTxUrl(lastTxHash)}
              target="_blank"
              rel="noreferrer"
            >
              {formatAddress(lastTxHash, 8, 8)}
              <ExternalLink className="size-3.5" />
            </a>
          </AlertDescription>
        </Alert>
      )}

      {/* Queue / History Tabs & Hint */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Proposal view"
          className="flex items-center gap-2"
        >
          <button
            role="tab"
            type="button"
            aria-selected={tab === "queue"}
            onClick={() => {
              setTab("queue")
              setExpandedKey(queueRecords[0] ? consensusRecordKey(queueRecords[0]) : null)
            }}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold transition-colors duration-120 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === "queue"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-surface-container-low"
            )}
          >
            Queue
            {queueRecords.length > 0 && (
              <span
                className={cn(
                  "ml-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[11px] leading-none font-semibold tabular-nums",
                  tab === "queue"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-surface-container text-foreground"
                )}
              >
                {queueRecords.length}
              </span>
            )}
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === "history"}
            onClick={() => {
              setTab("history")
              setExpandedKey(historyRecords[0] ? consensusRecordKey(historyRecords[0]) : null)
            }}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold transition-colors duration-120 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === "history"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-surface-container-low"
            )}
          >
            History
            {historyRecords.length > 0 && (
              <span className="ml-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-surface-container px-1 text-[11px] leading-none font-semibold tabular-nums text-foreground">
                {historyRecords.length}
              </span>
            )}
          </button>
        </div>

        <p className="text-xs text-muted-foreground">
          Click any row to inspect signer quorum &amp; Soroban contract details
        </p>
      </div>

      {/* Proposals Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {loading ? (
          <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            Loading proposals...
          </div>
        ) : visibleRecords.length === 0 ? (
          <Empty className="min-h-52 rounded-none border-0 px-6 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon"><Scale /></EmptyMedia>
              <EmptyTitle className="text-base">
              {tab === "queue"
                ? "No pending approvals"
                : "No completed proposals yet"}
              </EmptyTitle>
              <EmptyDescription>
              {tab === "queue"
                ? "Withdrawal and automation proposals awaiting member signatures will appear here."
                : "Executed withdrawals and activated automation grants will appear here."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-container-low">
                  <th className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Proposal ID
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Type
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Vault
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Recipient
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
                {visibleRecords.map((item) => {
                  if (item.kind === "automation") {
                    const record = item.record
                    const { vault, proposal, threshold } = record
                    const key = automationRecordKey(record)
                    const isExpanded = expandedKey === key
                    const approved = !!address && proposal.approvals.includes(address)
                    const isMember = !!address && vault.members.some((member) => member.address === address)
                    const activated = proposal.automation_id != null
                    const canApprove = !activated && isMember && !approved
                    const assetMeta = config.assets.find((candidate) => candidate.contractId === proposal.token)
                    const assetCode = assetMeta?.code ?? formatAddress(proposal.token)
                    const quorumPct = Math.min(100, Math.round((proposal.approvals.length / threshold) * 100))

                    return (
                      <Fragment key={key}>
                        <tr
                          onClick={() => setExpandedKey((current) => current === key ? null : key)}
                          className="cursor-pointer transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
                        >
                          <td className="px-5 py-4 align-middle">
                            <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-foreground">
                              {isExpanded ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />}
                              AST-A{proposal.id.toString().padStart(3, "0")}
                            </div>
                          </td>
                          <td className="px-4 py-4 align-middle">
                            <span className="inline-flex items-center rounded-md bg-info-container px-2.5 py-0.5 text-xs font-semibold text-on-info-container">
                              automation
                            </span>
                          </td>
                          <td className="px-4 py-4 align-middle font-heading text-sm font-semibold text-foreground tabular-nums">
                            {formatTokenAmount(proposal.amount_per_run, assetMeta?.decimals)} {assetCode}
                            <span className="block text-[11px] font-medium text-muted-foreground">per run</span>
                          </td>
                          <td className="px-4 py-4 align-middle" onClick={(event) => event.stopPropagation()}>
                            <Link to={`/vaults/${vault.contract_id}`} className="font-medium text-foreground transition-colors hover:text-primary hover:underline">
                              {vault.name}
                            </Link>
                          </td>
                          <td className="px-4 py-4 align-middle font-mono text-xs text-muted-foreground">
                            {formatAddress(proposal.to, 4, 4)}
                          </td>
                          <td className="px-4 py-4 align-middle">
                            {activated ? (
                              <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">Activated</Badge>
                            ) : (
                              <Badge className="h-6 rounded-md border-transparent bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container tabular-nums">
                                Approvals ({proposal.approvals.length}/{threshold})
                              </Badge>
                            )}
                          </td>
                          <td className="px-5 py-4 text-right align-middle" onClick={(event) => event.stopPropagation()}>
                            {canApprove ? (
                              <Button size="sm" onClick={() => void approveAutomation(record)} disabled={busyId !== null} className="h-8 rounded-lg bg-success px-4 text-xs font-semibold text-success-foreground hover:bg-success/90">
                                {busyId === key && <LoaderCircle className="size-3.5 animate-spin" />}
                                Approve
                              </Button>
                            ) : approved && !activated ? (
                              <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container"><Check className="size-3" />You approved</Badge>
                            ) : !activated && !address ? (
                              <Button size="sm" variant="outline" onClick={() => void authModal().catch(() => {})} className="h-8 rounded-lg bg-card px-3 text-xs font-semibold">Connect wallet</Button>
                            ) : !activated ? (
                              <span className="text-xs font-medium text-muted-foreground">Member only</span>
                            ) : (
                              <span className="text-xs font-medium text-muted-foreground">Grant active</span>
                            )}
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={7} className="bg-surface-container-low/75 px-8 py-5">
                              <div className="grid gap-5 md:grid-cols-2">
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Automation terms</div>
                                  <div className="mt-1 text-xs text-foreground">
                                    {formatTokenAmount(proposal.total_amount, assetMeta?.decimals)} {assetCode} total · every {Number(proposal.interval_seconds).toLocaleString()} seconds
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">To Recipient</div>
                                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                                    <span>{formatAddress(proposal.to, 6, 4)}</span>
                                    <CopyButton value={proposal.to} label="Copy recipient address" />
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Quorum Check</div>
                                  <div className="mt-1.5 flex items-center gap-3">
                                    <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-container-highest">
                                      <div className={cn("h-full rounded-full transition-all duration-200", activated ? "bg-success" : "bg-info")} style={{ width: `${quorumPct}%` }} />
                                    </div>
                                    <span className={cn("text-xs font-medium", activated ? "text-on-success-container dark:text-success" : "text-info")}>
                                      {activated ? "Threshold met · Grant activated on-chain" : `${proposal.approvals.length} of ${threshold} members approved · Grant activates at quorum`}
                                    </span>
                                  </div>
                                </div>
                                <div>
                                  <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Signatures</div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground">
                                    {proposal.approvals.map((signer) => {
                                      const member = vault.members.find((entry) => entry.address === signer)
                                      return <span key={signer} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px]"><Check className="size-3 text-success" />{member ? `${member.name} (${formatAddress(signer, 4, 4)})` : formatAddress(signer, 4, 4)}</span>
                                    })}
                                  </div>
                                </div>
                              </div>
                              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                                <span>On-chain Automation Proposal #{proposal.id} · Asset: {assetCode}</span>
                                <span className="inline-flex items-center gap-1 font-mono">Soroban Contract: {formatAddress(vault.contract_id, 4, 4)}<CopyButton value={vault.contract_id} label="Copy vault contract ID" /></span>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  }

                  const record = item.record
                  const { vault, proposal, threshold } = record
                  const key = recordKey(record)
                  const isExpanded = expandedKey === key
                  const approved =
                    !!address && proposal.approvals.includes(address)
                  const isMember =
                    !!address &&
                    vault.members.some((member) => member.address === address)
                  const canApprove = !proposal.executed && isMember && !approved
                  const canExecute =
                    !proposal.executed &&
                    isMember &&
                    proposal.approvals.length >= threshold
                  const assetMeta = config.assets.find(
                    (candidate) => candidate.contractId === proposal.token
                  )
                  const assetCode =
                    assetMeta?.code ?? formatAddress(proposal.token)
                  const quorumPct = Math.min(
                    100,
                    Math.round((proposal.approvals.length / threshold) * 100)
                  )

                  return (
                    <Fragment key={key}>
                      <tr
                        onClick={() =>
                          setExpandedKey((current) =>
                            current === key ? null : key
                          )
                        }
                        className="cursor-pointer transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
                      >
                        <td className="px-5 py-4 align-middle">
                          <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-foreground">
                            {isExpanded ? (
                              <ChevronDown className="size-3.5 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="size-3.5 text-muted-foreground" />
                            )}
                            AST-{proposal.id.toString().padStart(4, "0")}
                          </div>
                        </td>

                        <td className="px-4 py-4 align-middle">
                          <span className="inline-flex items-center rounded-md bg-type-send-bg px-2.5 py-0.5 text-xs font-semibold text-type-send-text">
                            send
                          </span>
                        </td>

                        <td className="px-4 py-4 align-middle font-heading text-sm font-semibold text-foreground tabular-nums">
                          {formatTokenAmount(
                            proposal.amount,
                            assetMeta?.decimals
                          )}{" "}
                          <span className="font-medium text-muted-foreground">
                            {assetCode}
                          </span>
                        </td>

                        <td
                          className="px-4 py-4 align-middle"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Link
                            to={`/vaults/${vault.contract_id}`}
                            className="font-medium text-foreground transition-colors hover:text-primary hover:underline"
                          >
                            {vault.name}
                          </Link>
                        </td>

                        <td className="px-4 py-4 align-middle font-mono text-xs text-muted-foreground">
                          {formatAddress(proposal.to, 4, 4)}
                        </td>

                        <td className="px-4 py-4 align-middle">
                          {proposal.executed ? (
                            <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">
                              Executed
                            </Badge>
                          ) : proposal.approvals.length >= threshold ? (
                            <Badge className="h-6 rounded-md border-transparent bg-info-container px-2.5 text-xs font-semibold text-on-info-container tabular-nums">
                              Ready ({proposal.approvals.length}/{threshold})
                            </Badge>
                          ) : (
                            <Badge className="h-6 rounded-md border-transparent bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container tabular-nums">
                              Approvals ({proposal.approvals.length}/{threshold}
                              )
                            </Badge>
                          )}
                        </td>

                        <td
                          className="px-5 py-4 text-right align-middle"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {canExecute ? (
                            <Button
                              size="sm"
                              onClick={() => void execute(record)}
                              disabled={busyId !== null}
                              className="h-8 rounded-lg bg-success px-4 text-xs font-semibold text-success-foreground hover:bg-success/90"
                            >
                              {busyId === key && (
                                <LoaderCircle className="size-3.5 animate-spin" />
                              )}
                              Execute
                            </Button>
                          ) : canApprove ? (
                            <Button
                              size="sm"
                              onClick={() => void approve(record)}
                              disabled={busyId !== null}
                              className="h-8 rounded-lg bg-success px-4 text-xs font-semibold text-success-foreground hover:bg-success/90"
                            >
                              {busyId === key && (
                                <LoaderCircle className="size-3.5 animate-spin" />
                              )}
                              Approve
                            </Button>
                          ) : approved && !proposal.executed ? (
                            <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">
                              <Check className="size-3" />
                              You approved
                            </Badge>
                          ) : !proposal.executed && !address ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void authModal().catch(() => {})}
                              className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
                            >
                              Connect wallet
                            </Button>
                          ) : !proposal.executed ? (
                            <span className="text-xs font-medium text-muted-foreground">
                              Member only
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-muted-foreground">
                              Settled
                            </span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td
                            colSpan={7}
                            className="bg-surface-container-low/75 px-8 py-5"
                          >
                            <div className="grid gap-5 md:grid-cols-2">
                              <div>
                                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  From Vault
                                </div>
                                <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                                  <span>
                                    {formatAddress(vault.contract_id, 6, 4)}
                                  </span>
                                  <CopyButton
                                    value={vault.contract_id}
                                    label="Copy vault contract ID"
                                  />
                                  <span className="font-sans text-muted-foreground">
                                    ({vault.name})
                                  </span>
                                </div>
                              </div>

                              <div>
                                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  To Recipient
                                </div>
                                <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                                  <span>
                                    {formatAddress(proposal.to, 6, 4)}
                                  </span>
                                  <CopyButton
                                    value={proposal.to}
                                    label="Copy recipient address"
                                  />
                                </div>
                              </div>

                              <div>
                                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  Quorum Check
                                </div>
                                <div className="mt-1.5 flex items-center gap-3">
                                  <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-container-highest">
                                    <div
                                      className={cn(
                                        "h-full rounded-full transition-all duration-200",
                                        proposal.executed
                                          ? "bg-success"
                                          : "bg-info"
                                      )}
                                      style={{ width: `${quorumPct}%` }}
                                    />
                                  </div>
                                  <span
                                    className={cn(
                                      "text-xs font-medium",
                                      proposal.executed
                                        ? "text-on-success-container dark:text-success"
                                        : "text-info"
                                    )}
                                  >
                                    {proposal.executed
                                      ? "Threshold met · Executed on-chain"
                                      : proposal.approvals.length >= threshold
                                        ? "Threshold met · Ready to execute"
                                        : `${proposal.approvals.length} of ${threshold} members approved · Execution unlocks when the threshold is met`}
                                  </span>
                                </div>
                              </div>

                              <div>
                                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  Signatures
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground">
                                  {proposal.approvals.length === 0 ? (
                                    <span className="text-muted-foreground">
                                      No signatures yet
                                    </span>
                                  ) : (
                                    proposal.approvals.map((signer) => {
                                      const member = vault.members.find(
                                        (m) => m.address === signer
                                      )
                                      return (
                                        <span
                                          key={signer}
                                          className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px]"
                                        >
                                          <Check className="size-3 text-success" />
                                          {member
                                            ? `${member.name} (${formatAddress(signer, 4, 4)})`
                                            : formatAddress(signer, 4, 4)}
                                        </span>
                                      )
                                    })
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                              <span>
                                On-chain Proposal #{proposal.id} · Asset:{" "}
                                {assetCode}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono">
                                Soroban Contract:{" "}
                                {formatAddress(vault.contract_id, 4, 4)}
                                <CopyButton
                                  value={vault.contract_id}
                                  label="Copy Soroban contract ID"
                                />
                              </span>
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

      {/* Vault picker dialog for + New Proposal when multiple vaults exist */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-lg font-bold">
              Select a vault
            </DialogTitle>
            <DialogDescription>
              Choose which vault should initiate this withdrawal proposal.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-1">
            {vaults.map((vault) => (
              <Link
                key={vault.contract_id}
                to={`/vaults/${vault.contract_id}/withdraw`}
                onClick={() => setPickerOpen(false)}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:bg-surface-container-low"
              >
                <div className="min-w-0">
                  <div className="truncate font-heading text-sm font-semibold text-foreground">
                    {vault.name}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                    {formatAddress(vault.contract_id, 6, 4)} · {vault.threshold}
                    -of-{vault.members.length} signers
                  </div>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default ConsensusPage
