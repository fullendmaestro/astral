import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"
import { useAddress } from "@stellar-wallets-kit/react"
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react"

import { useConsensusCount } from "@/components/consensus-count-context"
import { CopyButton } from "@/components/copy-button"
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  fetchTreasuryBalance,
  fetchTreasuryAutomationProposals,
  fetchTreasuryProposals,
  createTreasuryClient,
  formatAddress,
  formatTokenAmount,
  getTreasuryConfig,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type VaultSnapshot = {
  usdcBalance: bigint
  xlmBalance: bigint
  eurcBalance: bigint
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
  const address = useAddress()
  const { setPendingCount } = useConsensusCount()
  const [vaults, setVaults] = useState<VaultRecord[]>([])
  const [snapshots, setSnapshots] = useState<Record<string, VaultSnapshot>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const config = useMemo(() => getTreasuryConfig(), [])
  const stablecoin = config.assets.find((asset) => asset.code === "USDC")
  const nativeAsset = config.assets.find((asset) => asset.code === "XLM")
  const euroAsset = config.assets.find((asset) => asset.code === "EURC")

  const loadVaults = useCallback(async () => {
    try {
      const records = await fetchVaultRegistry()
      const visibleRecords = address
        ? (
            await Promise.all(
              records.map(async (vault) => {
                const client = createTreasuryClient({ contractId: vault.contract_id })
                const currentMembers = await client.get_members()
                return currentMembers.result.includes(address) ? vault : null
              })
            )
          ).filter((vault): vault is VaultRecord => vault !== null)
        : []
      setError(null)
      setVaults(visibleRecords)
      setExpandedId((current) => {
        if (current && visibleRecords.some((v) => v.contract_id === current)) {
          return current
        }
        return visibleRecords[0] ? visibleRecords[0].contract_id : null
      })
      const nextSnapshots = await Promise.all(
        visibleRecords.map(async (vault) => {
          const [usdcBalance, xlmBalance, eurcBalance, proposals, automationProposals] = await Promise.all([
            stablecoin
              ? fetchTreasuryBalance(vault.contract_id, stablecoin.contractId)
              : Promise.resolve(0n),
            nativeAsset
              ? fetchTreasuryBalance(vault.contract_id, nativeAsset.contractId)
              : Promise.resolve(0n),
            euroAsset
              ? fetchTreasuryBalance(vault.contract_id, euroAsset.contractId)
              : Promise.resolve(0n),
            fetchTreasuryProposals(vault.contract_id),
            fetchTreasuryAutomationProposals(vault.contract_id),
          ])
          return [
            vault.contract_id,
            {
              usdcBalance,
              xlmBalance,
              eurcBalance,
              pendingProposals: proposals.filter(
                (proposal) => !proposal.executed
              ).length + automationProposals.filter(
                (proposal) => proposal.automation_id == null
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
  }, [address, stablecoin, nativeAsset, euroAsset, setPendingCount])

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
  const eurcTotal = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.eurcBalance,
    0n
  )
  const portfolioValue = config.assets.reduce((total, asset) => {
    const balance = asset.code === "USDC" ? usdcTotal : asset.code === "XLM" ? xlmTotal : eurcTotal
    return total + Number(balance) / 10 ** asset.decimals * asset.usdPrice
  }, 0)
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
          label="Total Asset Value Held"
          value={
            loading
              ? "—"
              : new Intl.NumberFormat(undefined, {
                  style: "currency",
                  currency: "USD",
                  maximumFractionDigits: 2,
                }).format(portfolioValue)
          }
          footer={
            <div className="flex items-center gap-2">
              <AvatarGroup aria-label={`${config.assets.length} supported assets`}>
                {config.assets.slice(0, 2).map((asset) => (
                  <Avatar key={asset.code} title={asset.code}>
                    <AvatarImage src={asset.avatar} alt={asset.code} />
                    <AvatarFallback>{asset.code.slice(0, 2)}</AvatarFallback>
                  </Avatar>
                ))}
                {config.assets.length > 2 && (
                  <AvatarGroupCount title={config.assets.slice(2).map((asset) => asset.code).join(", ")}>
                    +{config.assets.length - 2}
                  </AvatarGroupCount>
                )}
              </AvatarGroup>
              <span>{config.assets.length} assets included</span>
            </div>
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
            Click any row to inspect members, balances &amp; Soroban contract
            details
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {loading ? (
            <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading registered vaults...
            </div>
          ) : vaults.length === 0 ? (
            <Empty className="min-h-56 rounded-none border-0 px-6 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon"><Wallet /></EmptyMedia>
                <EmptyTitle className="text-base">
                  {!address
                    ? "Connect your Stellar wallet"
                    : "No vaults for this wallet"}
                </EmptyTitle>
                <EmptyDescription>
                  {!address
                    ? "Connect a wallet to see vaults where your address is a current on-chain member."
                    : "This wallet is not a current member of any registered vault."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                {address && (
                  <Button render={<Link to="/vaults/new" />}>
                    <Plus className="size-4" />
                    Create a vault
                  </Button>
                )}
              </EmptyContent>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-container-low">
                    <th className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Vault
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Quorum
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
                      euroAsset={euroAsset}
                      isExpanded={expandedId === vault.contract_id}
                      onToggle={() =>
                        setExpandedId((current) =>
                          current === vault.contract_id
                            ? null
                            : vault.contract_id
                        )
                      }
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
  euroAsset,
  isExpanded,
  onToggle,
}: {
  vault: VaultRecord
  snapshot?: VaultSnapshot
  stablecoin?: VaultAsset
  nativeAsset?: VaultAsset
  euroAsset?: VaultAsset
  isExpanded: boolean
  onToggle: () => void
}) {
  const memberCount = vault.members.length
  const pendingCount = snapshot?.pendingProposals ?? 0

  return (
    <Fragment>
      <tr
        onClick={onToggle}
        className="cursor-pointer transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
      >
        <td className="px-5 py-3.5 align-middle">
          <div className="flex items-center gap-2.5">
            {isExpanded ? (
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            )}
            <Link
              to={`/vaults/${vault.contract_id}`}
              onClick={(event) => event.stopPropagation()}
              className="font-heading text-[15px] font-semibold whitespace-nowrap text-foreground transition-colors hover:text-primary hover:underline"
            >
              {vault.name}
            </Link>
          </div>
        </td>

        <td className="px-4 py-3.5 align-middle">
          <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold whitespace-nowrap text-on-success-container">
            {vault.threshold}-of-{memberCount} Signers
          </Badge>
        </td>

        <td className="px-4 py-3.5 text-right align-middle">
          <div className="font-heading text-[15px] font-bold whitespace-nowrap text-foreground tabular-nums">
            {snapshot && stablecoin
              ? `${formatTokenAmount(snapshot.usdcBalance, stablecoin.decimals)} USDC`
              : "—"}
          </div>
        </td>

        <td
          className="px-5 py-3.5 text-right align-middle"
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            size="sm"
            className="h-8 rounded-lg px-3.5 text-xs font-semibold"
            render={<Link to={`/vaults/${vault.contract_id}`} />}
          >
            Open
            <ArrowRight className="size-3.5" />
          </Button>
        </td>
      </tr>

      {isExpanded && (
        <tr>
          <td colSpan={4} className="bg-surface-container-low/75 px-8 py-5">
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Vault Contract
                </div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-foreground">
                  <span>{formatAddress(vault.contract_id, 6, 4)}</span>
                  <CopyButton
                    value={vault.contract_id}
                    label="Copy vault contract ID"
                  />
                  <span className="font-sans text-muted-foreground">
                    (Created {formatDate(vault.created_at)})
                  </span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Quorum Policy
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-foreground">
                  <span>
                    {vault.threshold} of {memberCount} signers required to
                    execute withdrawals
                  </span>
                  {pendingCount > 0 ? (
                    <Link
                      to="/consensus"
                      className="font-semibold text-warning hover:underline"
                    >
                      {pendingCount} pending in queue →
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">· 0 pending</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Asset Balances
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground tabular-nums">
                  <span>
                    <strong className="font-semibold">
                      {snapshot && stablecoin
                        ? formatTokenAmount(
                            snapshot.usdcBalance,
                            stablecoin.decimals
                          )
                        : "—"}
                    </strong>{" "}
                    <span className="text-muted-foreground">USDC</span>
                  </span>
                  <span>
                    <strong className="font-semibold">
                      {snapshot && nativeAsset
                        ? formatTokenAmount(
                            snapshot.xlmBalance,
                            nativeAsset.decimals
                          )
                        : "—"}
                    </strong>{" "}
                    <span className="text-muted-foreground">XLM</span>
                  </span>
                  <span>
                    <strong className="font-semibold">
                      {snapshot && euroAsset
                        ? formatTokenAmount(snapshot.eurcBalance, euroAsset.decimals)
                        : "—"}
                    </strong>{" "}
                    <span className="text-muted-foreground">EURC</span>
                  </span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Members
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground">
                  {vault.members.map((member) => (
                    <span
                      key={member.address}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px]"
                    >
                      {member.name} ({formatAddress(member.address, 4, 4)})
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs text-muted-foreground">
              <span>
                {memberCount} {memberCount === 1 ? "Signer" : "Signers"} ·
                Threshold: {vault.threshold}-of-{memberCount} · Assets: USDC,
                XLM, EURC
              </span>
              <div className="flex items-center gap-2">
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
              </div>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  )
}
