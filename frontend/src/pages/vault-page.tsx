import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"
import {
  ArrowRight,
  LoaderCircle,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react"

import { useConsensusCount } from "@/components/consensus-count-context"
import { CopyButton } from "@/components/copy-button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  fetchTreasuryBalance,
  fetchTreasuryProposals,
  formatAddress,
  formatTokenAmount,
  getTreasuryConfig,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type VaultSnapshot = {
  usdcBalance: bigint
  xlmBalance: bigint
  pendingProposals: number
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value))
}

export function VaultPage() {
  const { setPendingCount } = useConsensusCount()
  const [vaults, setVaults] = useState<VaultRecord[]>([])
  const [snapshots, setSnapshots] = useState<Record<string, VaultSnapshot>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const config = useMemo(() => getTreasuryConfig(), [])
  const stablecoin = config.assets.find((asset) => asset.code === "USDC")
  const nativeAsset = config.assets.find((asset) => asset.code === "XLM")

  const loadVaults = useCallback(async () => {
    try {
      const records = await fetchVaultRegistry()
      setError(null)
      setVaults(records)
      const nextSnapshots = await Promise.all(
        records.map(async (vault) => {
          const [usdcBalance, xlmBalance, proposals] = await Promise.all([
            stablecoin
              ? fetchTreasuryBalance(vault.contract_id, stablecoin.contractId)
              : Promise.resolve(0n),
            nativeAsset
              ? fetchTreasuryBalance(vault.contract_id, nativeAsset.contractId)
              : Promise.resolve(0n),
            fetchTreasuryProposals(vault.contract_id),
          ])
          return [
            vault.contract_id,
            {
              usdcBalance,
              xlmBalance,
              pendingProposals: proposals.filter(
                (proposal) => !proposal.executed
              ).length,
            },
          ] as const
        })
      )
      const map = Object.fromEntries(nextSnapshots)
      setSnapshots(map)
      const totalPending = nextSnapshots.reduce(
        (total, [, snapshot]) => total + snapshot.pendingProposals,
        0
      )
      setPendingCount(totalPending)
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load vaults."
      )
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [stablecoin, nativeAsset, setPendingCount])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void loadVaults(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadVaults])

  function refreshVaults() {
    setRefreshing(true)
    void loadVaults()
  }

  const networkLabel =
    config.network === "testnet" ? "Stellar Testnet" : "Stellar Mainnet"

  const pendingCount = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.pendingProposals,
    0
  )
  const usdcTotal = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.usdcBalance,
    0n
  )
  const xlmTotal = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.xlmBalance,
    0n
  )
  const uniqueMemberCount = useMemo(() => {
    const set = new Set<string>()
    for (const vault of vaults) {
      for (const member of vault.members) {
        set.add(member.address)
      }
    }
    return set.size
  }, [vaults])

  return (
    <section className="flex w-full flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Vaults
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {loading
              ? `Loading Soroban vaults on ${networkLabel}`
              : `${vaults.length} Active Soroban ${vaults.length === 1 ? "Vault" : "Vaults"} on ${networkLabel}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={refreshVaults}
            disabled={loading || refreshing}
            aria-label="Refresh vaults"
            title="Refresh vaults"
            className="size-9 bg-card"
          >
            <RefreshCw
              className={refreshing ? "size-4 animate-spin" : "size-4"}
            />
          </Button>
          <Button
            size="lg"
            className="px-4 font-semibold"
            render={<Link to="/vaults/new" />}
          >
            <Plus className="size-4" />
            Create Vault
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Could not load vault data</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* 3 KPI Summary Cards */}
      <section
        aria-label="Treasury summary"
        className="grid gap-4 md:grid-cols-3"
      >
        <KpiCard
          label="Total USDC Held"
          value={
            loading
              ? "—"
              : stablecoin
                ? `${formatTokenAmount(usdcTotal, stablecoin.decimals)} USDC`
                : "Not configured"
          }
          footer={
            loading
              ? "Reading live Soroban balances"
              : nativeAsset
                ? `Plus ${formatTokenAmount(xlmTotal, nativeAsset.decimals)} XLM in reserves`
                : "Live on-chain stablecoin balance"
          }
        />
        <KpiCard
          label="Active Soroban Vaults"
          value={loading ? "—" : vaults.length.toString()}
          footer={
            loading
              ? "Loading registry"
              : `${uniqueMemberCount} unique ${uniqueMemberCount === 1 ? "signer" : "signers"} · ${networkLabel}`
          }
        />
        <KpiCard
          label="Pending Consensus"
          value={
            loading
              ? "—"
              : `${pendingCount} ${pendingCount === 1 ? "Proposal" : "Proposals"}`
          }
          footer={
            <Link
              to="/consensus"
              className="inline-flex items-center gap-1 font-semibold text-info transition-colors hover:underline"
            >
              Review Queue
              <ArrowRight className="size-3.5" />
            </Link>
          }
        />
      </section>

      {/* Vault table section */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
            All Vaults ({vaults.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Select a vault to manage assets, members, and approvals
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {loading ? (
            <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading registered vaults...
            </div>
          ) : vaults.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-surface-container-low">
                <Wallet className="size-5 text-muted-foreground" />
              </div>
              <h3 className="font-heading text-base font-semibold">
                No vaults registered yet
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Create a vault to establish its member group and approval
                threshold on-chain.
              </p>
              <Button className="mt-5" render={<Link to="/vaults/new" />}>
                <Plus className="size-4" />
                Create your first vault
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-container-low">
                    <th className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Vault
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Quorum
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Configuration
                    </th>
                    <th className="px-4 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Balance
                    </th>
                    <th className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {vaults.map((vault) => (
                    <VaultRow
                      key={vault.contract_id}
                      vault={vault}
                      snapshot={snapshots[vault.contract_id]}
                      stablecoin={stablecoin}
                      nativeAsset={nativeAsset}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function KpiCard({
  label,
  value,
  footer,
}: {
  label: string
  value: string
  footer: ReactNode
}) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-xs">
      <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {label}
      </span>
      <div className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">
        {value}
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{footer}</div>
    </div>
  )
}

function VaultRow({
  vault,
  snapshot,
  stablecoin,
  nativeAsset,
}: {
  vault: VaultRecord
  snapshot?: VaultSnapshot
  stablecoin?: VaultAsset
  nativeAsset?: VaultAsset
}) {
  const memberCount = vault.members.length
  const pendingCount = snapshot?.pendingProposals ?? 0

  return (
    <tr className="transition-colors duration-120 ease-out hover:bg-surface-container-low/45">
      <td className="px-5 py-4 align-middle">
        <Link
          to={`/vaults/${vault.contract_id}`}
          className="font-heading text-[15px] font-semibold text-foreground transition-colors hover:text-primary hover:underline"
        >
          {vault.name}
        </Link>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{formatAddress(vault.contract_id)}</span>
          <CopyButton
            value={vault.contract_id}
            label={`Copy ${vault.name} contract ID`}
          />
          <span aria-hidden="true">·</span>
          <span>Created {formatDate(vault.created_at)}</span>
        </div>
      </td>

      <td className="px-4 py-4 align-middle">
        <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">
          {vault.threshold}-of-{memberCount} Signers
        </Badge>
      </td>

      <td className="px-4 py-4 align-middle text-[13px] text-muted-foreground">
        <div>
          <span className="font-medium text-foreground">{memberCount}</span>{" "}
          {memberCount === 1 ? "Member" : "Members"}
          <span className="mx-1.5" aria-hidden="true">
            ·
          </span>
          {pendingCount > 0 ? (
            <span className="font-medium text-warning">
              {pendingCount} pending
            </span>
          ) : (
            <span>0 pending</span>
          )}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          USDC &amp; XLM supported
        </div>
      </td>

      <td className="px-4 py-4 text-right align-middle">
        <div className="font-heading text-[15px] font-bold text-foreground tabular-nums">
          {snapshot && stablecoin
            ? `${formatTokenAmount(snapshot.usdcBalance, stablecoin.decimals)} USDC`
            : "—"}
        </div>
        {snapshot && nativeAsset && snapshot.xlmBalance > 0n && (
          <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {formatTokenAmount(snapshot.xlmBalance, nativeAsset.decimals)} XLM
          </div>
        )}
      </td>

      <td className="px-5 py-4 text-right align-middle">
        <div className="inline-flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
            render={<Link to={`/vaults/${vault.contract_id}/deposit`} />}
          >
            Deposit
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
            render={<Link to={`/vaults/${vault.contract_id}/withdraw`} />}
          >
            Withdraw
          </Button>
          <Button
            size="sm"
            className="h-8 rounded-lg px-3.5 text-xs font-semibold"
            render={<Link to={`/vaults/${vault.contract_id}`} />}
          >
            Open
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </td>
    </tr>
  )
}
