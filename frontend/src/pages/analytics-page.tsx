import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  BarChart3,
  CircleDollarSign,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { AssetIcon } from "@/components/asset-icon"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  createTreasuryClient,
  fetchTreasuryBalance,
  fetchTreasuryProposals,
  formatTokenAmount,
  getTreasuryConfig,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type VaultAnalytics = {
  vault: VaultRecord
  members: number
  threshold: number
  balances: Record<string, bigint | null>
  proposals: number
  executed: number
  error?: string
}

type AnalyticsSnapshot = {
  vaults: VaultAnalytics[]
  errors: string[]
}

const currency = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
})

export function AnalyticsPage() {
  const config = useMemo(() => getTreasuryConfig(), [])
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const registry = await fetchVaultRegistry(signal)
      const results = await Promise.all(
        registry
          .filter((vault) => vault.network === config.network)
          .map(async (vault): Promise<VaultAnalytics> => {
            try {
              const client = createTreasuryClient({ contractId: vault.contract_id })
              const [membersTx, thresholdTx, proposals, balances] = await Promise.all([
                client.get_members(),
                client.get_threshold(),
                fetchTreasuryProposals(vault.contract_id),
                Promise.all(
                  config.assets.map(async (asset) => {
                    try {
                      return [asset.contractId, await fetchTreasuryBalance(vault.contract_id, asset.contractId)] as const
                    } catch {
                      return [asset.contractId, null] as const
                    }
                  })
                ),
              ])
              return {
                vault,
                members: membersTx.result.length,
                threshold: thresholdTx.result,
                balances: Object.fromEntries(balances),
                proposals: proposals.length,
                executed: proposals.filter((proposal) => proposal.executed).length,
              }
            } catch (error) {
              return {
                vault,
                members: vault.members.length,
                threshold: vault.threshold,
                balances: Object.fromEntries(config.assets.map((asset) => [asset.contractId, null])),
                proposals: 0,
                executed: 0,
                error: error instanceof Error ? error.message : "Unable to read vault analytics.",
              }
            }
          })
      )
      if (signal?.aborted) return
      setSnapshot({
        vaults: results,
        errors: results.filter((result) => result.error).map((result) => `${result.vault.name}: ${result.error}`),
      })
    } catch (error) {
      if (signal?.aborted) return
      setSnapshot({
        vaults: [],
        errors: [error instanceof Error ? error.message : "Unable to load the vault registry."],
      })
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [config.assets, config.network])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const vaults = snapshot?.vaults ?? []
  const signerCount = new Set(vaults.flatMap((vault) => vault.vault.members.map((member) => member.address))).size
  const assetTotals = config.assets.map((asset) => {
    const total = vaults.reduce((sum, vault) => sum + (vault.balances[asset.contractId] ?? 0n), 0n)
    const value = Number(total) / 10 ** asset.decimals * asset.usdPrice
    const unavailable = vaults.some((vault) => vault.balances[asset.contractId] === null)
    return { asset, total, value, unavailable }
  })
  const portfolioValue = assetTotals.reduce((sum, item) => sum + item.value, 0)
  const hasBalanceErrors = assetTotals.some((item) => item.unavailable)
  const visiblePortfolioValue = hasBalanceErrors ? null : portfolioValue
  const totalKnownValue = assetTotals.reduce((sum, item) => sum + item.value, 0)
  const proposalCount = vaults.reduce((sum, vault) => sum + vault.proposals, 0)
  const executedCount = vaults.reduce((sum, vault) => sum + vault.executed, 0)
  const executionRate = proposalCount ? executedCount / proposalCount * 100 : 0
  const averageVaultValue = vaults.length ? totalKnownValue / vaults.length : 0
  const averageSignerCount = vaults.length ? vaults.reduce((sum, vault) => sum + vault.members, 0) / vaults.length : 0
  const averageQuorum = vaults.length ? vaults.reduce((sum, vault) => sum + (vault.members ? vault.threshold / vault.members : 0), 0) / vaults.length * 100 : 0
  const topVault = vaults.map((vault) => ({
    ...vault,
    value: config.assets.reduce((sum, asset) => sum + Number(vault.balances[asset.contractId] ?? 0n) / 10 ** asset.decimals * asset.usdPrice, 0),
  })).sort((left, right) => right.value - left.value).slice(0, 5)
  const assetChartData = assetTotals.map(({ asset, value }) => ({ name: asset.code, value }))
  const proposalChartData = [
    { name: "Executed", value: executedCount, color: "var(--color-chart-3)" },
    { name: "Pending", value: Math.max(0, proposalCount - executedCount), color: "var(--color-chart-4)" },
  ].filter((item) => item.value > 0)

  function refresh() {
    setRefreshing(true)
    void load()
  }

  return (
    <section className="flex w-full flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-info">
            <BarChart3 className="size-3.5" /> TREASURY OVERVIEW
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">Analytics</h1>
          <p className="mt-1 text-sm text-muted-foreground">A live view of assets and activity across registered {config.network} vaults.</p>
        </div>
        <Button variant="outline" onClick={refresh} disabled={loading || refreshing}>
          {refreshing ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Refresh
        </Button>
      </header>

      {snapshot?.errors.length ? (
        <Alert variant="destructive">
          <AlertTitle>Some analytics could not be loaded</AlertTitle>
          <AlertDescription>{snapshot.errors.length === 1 ? snapshot.errors[0] : `${snapshot.errors.length} vaults had read errors. Unavailable balances are excluded from the totals.`}</AlertDescription>
        </Alert>
      ) : null}

      <section aria-label="Treasury metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total value" value={loading ? "—" : visiblePortfolioValue === null ? `≥ ${currency.format(totalKnownValue)}` : currency.format(visiblePortfolioValue)} detail={hasBalanceErrors ? "Partial balance data" : "Estimated supported asset value"} icon={<CircleDollarSign className="size-4" />} />
        <MetricCard label="Average vault size" value={loading ? "—" : currency.format(averageVaultValue)} detail={`${vaults.length} vaults · ${signerCount} unique signers`} icon={<Wallet className="size-4" />} />
        <MetricCard label="Average quorum" value={loading ? "—" : `${averageQuorum.toFixed(0)}%`} detail={`${averageSignerCount.toFixed(1)} signers per vault on average`} icon={<ShieldCheck className="size-4" />} />
        <MetricCard label="Proposal execution" value={loading ? "—" : `${executionRate.toFixed(0)}%`} detail={`${executedCount} executed of ${proposalCount} total`} icon={<Users className="size-4" />} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border px-5 py-4"><h2 className="font-heading text-base font-bold text-foreground">Asset value</h2><p className="mt-1 text-xs text-muted-foreground">Estimated USD value across all vaults</p></div>
          <div className="h-72 p-4">
            {loading ? <div className="flex h-full items-center justify-center"><LoadingLine /></div> : vaults.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No registered vaults on this network yet.</div> : <ResponsiveContainer width="100%" height="100%"><BarChart data={assetChartData} margin={{ top: 12, right: 12, bottom: 4, left: 8 }}>
              <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} width={62} tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} tickFormatter={(value: number) => currency.format(value)} />
              <Tooltip formatter={(value) => currency.format(Number(value))} cursor={{ fill: "var(--color-surface-container-low)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 10, color: "var(--color-foreground)" }} />
              <Bar dataKey="value" name="Estimated value" fill="var(--color-chart-2)" radius={[5, 5, 0, 0]} maxBarSize={64} />
            </BarChart></ResponsiveContainer>}
          </div>
          {!loading && <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border px-5 py-3">{assetTotals.map((item) => <div key={item.asset.contractId} className="flex items-center gap-2 text-xs text-muted-foreground"><AssetIcon code={item.asset.code} className="size-4" /><span>{formatTokenAmount(item.total, item.asset.decimals)} {item.asset.code}</span></div>)}</div>}
        </section>
        <section className="rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border px-5 py-4"><h2 className="font-heading text-base font-bold text-foreground">Vault comparison</h2><p className="mt-1 text-xs text-muted-foreground">Top five vaults by estimated USD value</p></div>
          <div className="h-72 p-4">
            {loading ? <div className="flex h-full items-center justify-center"><LoadingLine /></div> : topVault.length === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No vault data to compare.</div> : <ResponsiveContainer width="100%" height="100%"><BarChart data={topVault} layout="vertical" margin={{ top: 4, right: 14, bottom: 4, left: 12 }}>
              <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} tickFormatter={(value: number) => currency.format(value)} />
              <YAxis type="category" dataKey="vault.name" width={92} tickLine={false} axisLine={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }} />
              <Tooltip formatter={(value) => currency.format(Number(value))} cursor={{ fill: "var(--color-surface-container-low)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 10, color: "var(--color-foreground)" }} />
              <Bar dataKey="value" name="Estimated value" fill="var(--color-chart-1)" radius={[0, 5, 5, 0]} maxBarSize={28} />
            </BarChart></ResponsiveContainer>}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-border bg-card shadow-xs">
        <div className="border-b border-border px-5 py-4"><h2 className="font-heading text-base font-bold text-foreground">Proposal outcomes</h2><p className="mt-1 text-xs text-muted-foreground">Executed and currently pending withdrawals</p></div>
        <div className="grid items-center gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(200px,0.8fr)]">
          <div className="h-56">{loading ? <div className="flex h-full items-center justify-center"><LoadingLine /></div> : proposalCount === 0 ? <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No proposals recorded yet.</div> : <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={proposalChartData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={3} stroke="none">{proposalChartData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 10, color: "var(--color-foreground)" }} /></PieChart></ResponsiveContainer>}</div>
          <div className="space-y-3">{proposalChartData.length ? proposalChartData.map((item) => <div key={item.name} className="flex items-center justify-between rounded-lg bg-surface-container-low px-4 py-3"><div className="flex items-center gap-2.5"><span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} /><span className="text-sm text-muted-foreground">{item.name}</span></div><span className="font-heading text-lg font-bold tabular-nums text-foreground">{item.value}</span></div>) : <div className="text-center text-sm text-muted-foreground">Proposal stats appear here once activity begins.</div>}<div className="px-1 text-xs text-muted-foreground">{proposalCount} total proposal{proposalCount === 1 ? "" : "s"} across {vaults.length} vault{vaults.length === 1 ? "" : "s"}</div></div>
        </div>
      </section>
    </section>
  )
}

function MetricCard({ label, value, detail, icon }: { label: string; value: string; detail: ReactNode; icon: ReactNode }) {
  return <div className="rounded-xl border border-border bg-card p-5 shadow-xs"><div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</span><span className="text-info">{icon}</span></div><div className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">{value}</div><div className="mt-2 text-xs text-muted-foreground">{detail}</div></div>
}

function LoadingLine() {
  return <div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading on-chain analytics...</div>
}

export default AnalyticsPage
