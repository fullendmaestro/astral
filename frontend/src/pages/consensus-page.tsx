import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import {
  useAddress,
  useKitActions,
  useKitModals,
} from "@stellar-wallets-kit/react"
import {
  Check,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  Scale,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  createTreasuryClient,
  fetchTreasuryProposals,
  formatAddress,
  formatTokenAmount,
  formatTreasuryError,
  getExplorerTxUrl,
  getTreasuryConfig,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"
import type { WithdrawalProposal } from "@astral/treasury-contract"

type ProposalRecord = {
  vault: VaultRecord
  proposal: WithdrawalProposal
  threshold: number
}

export function ConsensusPage() {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const { authModal } = useKitModals()
  const config = getTreasuryConfig()
  const [records, setRecords] = useState<ProposalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [lastTxHash, setLastTxHash] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const vaults = await fetchVaultRegistry()
      const nextRecords = await Promise.all(
        vaults.map(async (vault) => {
          const client = createTreasuryClient({ contractId: vault.contract_id })
          const [threshold, proposals] = await Promise.all([
            client.get_threshold(),
            fetchTreasuryProposals(vault.contract_id),
          ])
          return proposals.map((proposal) => ({
            vault,
            proposal,
            threshold: threshold.result,
          }))
        })
      )
      setRecords(
        nextRecords
          .flat()
          .sort((left, right) => right.proposal.id - left.proposal.id)
      )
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
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [load])

  function refresh() {
    setRefreshing(true)
    void load()
  }

  async function approve(record: ProposalRecord) {
    if (!address) {
      await authModal()
      return
    }
    const key = `${record.vault.contract_id}:${record.proposal.id}`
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
      setRecords((current) =>
        current.map((item) =>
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
      )
    } catch (caught) {
      setActionError(formatTreasuryError(caught))
    } finally {
      setBusyId(null)
    }
  }

  const pending = records.filter((record) => !record.proposal.executed)

  return (
    <section className="flex w-full flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant="secondary">
              {config.network === "testnet"
                ? "Stellar Testnet"
                : "Stellar Mainnet"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {pending.length} pending
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Withdrawal approvals
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Review on-chain proposals and add your approval as a vault member.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={refresh}
          disabled={loading || refreshing}
        >
          {refreshing ? (
            <LoaderCircle className="mr-2 size-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 size-4" />
          )}
          Refresh
        </Button>
      </div>

      {(error || actionError) && (
        <Alert variant="destructive">
          <AlertTitle>
            {error ? "Proposal data unavailable" : "Approval failed"}
          </AlertTitle>
          <AlertDescription>{error ?? actionError}</AlertDescription>
        </Alert>
      )}

      {lastTxHash && (
        <Alert>
          <AlertTitle>Approval transaction confirmed</AlertTitle>
          <AlertDescription>
            <a
              className="inline-flex items-center gap-1 font-mono hover:underline"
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

      <Card>
        <CardHeader>
          <CardTitle>Proposals</CardTitle>
          <CardDescription>
            Approval counts and execution status are read from each vault
            contract.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading proposals...
            </div>
          ) : records.length === 0 ? (
            <div className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed px-5 text-center">
              <Scale className="mb-3 size-6 text-muted-foreground" />
              <p className="font-medium">No withdrawal proposals yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Proposals created by vault members will appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {records.map((record) => {
                const { vault, proposal, threshold } = record
                const key = `${vault.contract_id}:${proposal.id}`
                const approved =
                  !!address && proposal.approvals.includes(address)
                const canApprove =
                  !!address &&
                  !proposal.executed &&
                  !approved &&
                  vault.members.some((member) => member.address === address)
                const asset =
                  config.assets.find(
                    (candidate) => candidate.contractId === proposal.token
                  )?.code ?? formatAddress(proposal.token)

                return (
                  <li
                    key={key}
                    className="-mx-2 flex flex-col gap-3 rounded-lg px-2 py-4 transition-colors hover:bg-muted/30 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/vaults/${vault.contract_id}`}
                          className="font-medium hover:underline"
                        >
                          {vault.name}
                        </Link>
                        <Badge
                          className={
                            proposal.executed
                              ? "border-transparent bg-success-container text-on-success-container"
                              : "border-transparent bg-warning-container text-on-warning-container"
                          }
                        >
                          {proposal.executed
                            ? "Executed"
                            : "Awaiting approvals"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm tabular-nums">
                        {formatTokenAmount(proposal.amount)} {asset} to{" "}
                        <span className="font-mono text-xs">
                          {formatAddress(proposal.to, 6, 5)}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Proposal #{proposal.id} · {proposal.approvals.length} of{" "}
                        {threshold} approvals · {proposal.approvals.length}{" "}
                        member
                        {proposal.approvals.length === 1 ? "" : "s"} approved
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {address && approved && !proposal.executed && (
                        <Badge className="border-transparent bg-success-container text-on-success-container">
                          <Check className="mr-1 size-3" />
                          You approved
                        </Badge>
                      )}
                      {canApprove ? (
                        <Button
                          size="sm"
                          onClick={() => void approve(record)}
                          disabled={busyId !== null}
                        >
                          {busyId === key && (
                            <LoaderCircle className="mr-2 size-3.5 animate-spin" />
                          )}
                          Approve
                        </Button>
                      ) : !proposal.executed && !address ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void authModal().catch(() => {})}
                        >
                          Connect wallet
                        </Button>
                      ) : !proposal.executed && address && !approved ? (
                        <span className="text-xs text-muted-foreground">
                          Vault member only
                        </span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

export default ConsensusPage
