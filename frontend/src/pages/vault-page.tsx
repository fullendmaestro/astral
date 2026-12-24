import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { Link } from "react-router-dom"
import {
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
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
  fetchTreasuryBalance,
  fetchTreasuryProposals,
  getTreasuryConfig,
  formatTokenAmount,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type VaultSnapshot = {
  balance: bigint
  pendingProposals: number
}

function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value))
}

export function VaultPage() {
  const [vaults, setVaults] = useState<VaultRecord[]>([])
  const [snapshots, setSnapshots] = useState<Record<string, VaultSnapshot>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const config = useMemo(() => getTreasuryConfig(), [])
  const stablecoin = config.assets.find((asset) => asset.code === "USDC")

  const loadVaults = useCallback(async () => {
    try {
      const records = await fetchVaultRegistry()
      setError(null)
      setVaults(records)
      const nextSnapshots = await Promise.all(
        records.map(async (vault) => {
          const [balance, proposals] = await Promise.all([
            stablecoin
              ? fetchTreasuryBalance(vault.contract_id, stablecoin.contractId)
              : Promise.resolve(0n),
            fetchTreasuryProposals(vault.contract_id),
          ])
          return [
            vault.contract_id,
            {
              balance,
              pendingProposals: proposals.filter(
                (proposal) => !proposal.executed
              ).length,
            },
          ] as const
        })
      )
      setSnapshots(Object.fromEntries(nextSnapshots))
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
  }, [stablecoin])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => void loadVaults(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadVaults])

  function refreshVaults() {
    setRefreshing(true)
    void loadVaults()
  }

  const pendingCount = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.pendingProposals,
    0
  )
  const stablecoinTotal = Object.values(snapshots).reduce(
    (total, snapshot) => total + snapshot.balance,
    0n
  )

  return (
    <section className="flex w-full flex-col gap-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant="secondary" className="rounded-full">
              {config.network === "testnet"
                ? "Stellar Testnet"
                : "Stellar Mainnet"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Member-governed treasury
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Your vaults</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Manage shared treasury assets, members, and threshold-approved
            withdrawals from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={refreshVaults}
            disabled={loading || refreshing}
          >
            {refreshing ? (
              <LoaderCircle className="mr-2 size-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 size-4" />
            )}
            Refresh
          </Button>
          <Button size="sm" render={<Link to="/vaults/new" />}>
            <Plus className="mr-2 size-4" />
            Create vault
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Could not load vault data</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          label="Registered vaults"
          value={loading ? "—" : vaults.length.toString()}
          description="On the selected Stellar network"
          icon={<Wallet className="size-4" />}
        />
        <SummaryCard
          label="USDC held"
          value={
            loading
              ? "—"
              : stablecoin
                ? `${formatTokenAmount(stablecoinTotal, stablecoin.decimals)} USDC`
                : "Not configured"
          }
          description="Live on-chain balance"
          icon={<ShieldCheck className="size-4" />}
        />
        <SummaryCard
          label="Pending approvals"
          value={loading ? "—" : pendingCount.toString()}
          description="Withdrawals awaiting threshold"
          icon={<ArrowUpRight className="size-4" />}
        />
        <SummaryCard
          label="Network"
          value={config.network === "testnet" ? "Testnet" : "Mainnet"}
          description="Configured for this app"
          icon={<ExternalLink className="size-4" />}
        />
      </section>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Vault registry</CardTitle>
            <CardDescription className="mt-1">
              Vault contracts created with the Astral factory.
            </CardDescription>
          </div>
          <Badge variant="outline" className="shrink-0">
            {vaults.length} {vaults.length === 1 ? "vault" : "vaults"}
          </Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading registered vaults...
            </div>
          ) : vaults.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center rounded-lg border border-dashed px-5 text-center">
              <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-muted">
                <Wallet className="size-5 text-muted-foreground" />
              </div>
              <h2 className="font-medium">No vaults registered yet</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Create a vault to establish its member group and approval
                threshold on-chain.
              </p>
              <Button className="mt-5" render={<Link to="/vaults/new" />}>
                <Plus className="mr-2 size-4" />
                Create your first vault
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50">
                  <tr className="border-b text-xs tracking-wide text-muted-foreground uppercase">
                    <th className="px-3 py-2.5 font-medium">Vault</th>
                    <th className="px-3 py-2.5 font-medium">Members</th>
                    <th className="px-3 py-2.5 font-medium">Threshold</th>
                    <th className="px-3 py-2.5 font-medium">USDC balance</th>
                    <th className="px-3 py-2.5 font-medium">Pending</th>
                    <th className="px-3 py-2.5 font-medium">Created</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {vaults.map((vault) => (
                    <VaultRow
                      key={vault.contract_id}
                      vault={vault}
                      snapshot={snapshots[vault.contract_id]}
                      stablecoin={stablecoin}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function SummaryCard({
  label,
  value,
  description,
  icon,
}: {
  label: string
  value: string
  description: string
  icon: ReactNode
}) {
  return (
    <Card size="sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardDescription className="text-[11px] font-medium uppercase tracking-wide">
          {label}
        </CardDescription>
        <span className="text-muted-foreground">{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="text-xl font-semibold tracking-tight tabular-nums">
          {value}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  )
}

function VaultRow({
  vault,
  snapshot,
  stablecoin,
}: {
  vault: VaultRecord
  snapshot?: VaultSnapshot
  stablecoin?: VaultAsset
}) {
  return (
    <tr className="border-b transition-colors last:border-0 hover:bg-muted/30">
      <td className="px-3 py-3">
        <Link
          to={`/vaults/${vault.contract_id}`}
          className="font-medium hover:underline"
        >
          {vault.name}
        </Link>
        <div className="mt-1 font-mono text-xs text-muted-foreground">
          {shortAddress(vault.contract_id)}
        </div>
      </td>
      <td className="px-3 py-3">{vault.members.length}</td>
      <td className="px-3 py-3">
        <Badge variant="secondary">
          {vault.threshold} of {vault.members.length}
        </Badge>
      </td>
      <td className="px-3 py-3 font-medium tabular-nums">
        {snapshot && stablecoin
          ? `${formatTokenAmount(snapshot.balance, stablecoin.decimals)} USDC`
          : "—"}
      </td>
      <td className="px-3 py-3">
        {snapshot?.pendingProposals ? (
          <Badge className="border-transparent bg-warning-container text-on-warning-container">
            {snapshot.pendingProposals} pending
          </Badge>
        ) : (
          <span className="text-muted-foreground">None</span>
        )}
      </td>
      <td className="px-3 py-3 text-muted-foreground">
        {formatDate(vault.created_at)}
      </td>
      <td className="px-3 py-3 text-right">
        <Button
          size="sm"
          variant="outline"
          render={<Link to={`/vaults/${vault.contract_id}`} />}
        >
          Open
          <ArrowDownLeft className="ml-2 size-3.5" />
        </Button>
      </td>
    </tr>
  )
}
