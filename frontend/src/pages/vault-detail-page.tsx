import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Check,
  ExternalLink,
  LoaderCircle,
  ShieldCheck,
  Users,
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
import { Separator } from "@/components/ui/separator"
import {
  createTreasuryClient,
  fetchTreasuryBalance,
  fetchTreasuryProposals,
  formatAddress,
  formatTokenAmount,
  getTreasuryConfig,
  getExplorerTxUrl,
  type VaultAsset,
} from "@/lib/treasury"
import { fetchVaultRegistry, type VaultRecord } from "@/lib/vault-api"

type TabId = "assets" | "members" | "policies" | "automation"

type VaultDetails = {
  vault: VaultRecord
  onChainMembers: string[]
  threshold: number
  balances: Record<string, { value: bigint | null; error?: string }>
  proposals: Awaited<ReturnType<typeof fetchTreasuryProposals>>
}

export function VaultDetailPage() {
  const { contractId = "" } = useParams()
  const config = useMemo(() => getTreasuryConfig(), [])
  const [detailsResult, setDetailsResult] = useState<{
    contractId: string
    details?: VaultDetails
    error?: string
  } | null>(null)
  const [tab, setTab] = useState<TabId>("assets")
  const currentDetailsResult =
    detailsResult?.contractId === contractId ? detailsResult : null
  const details = currentDetailsResult?.details ?? null
  const loading = currentDetailsResult === null
  const error = currentDetailsResult?.error ?? null

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const registry = await fetchVaultRegistry(controller.signal)
        const vault = registry.find((item) => item.contract_id === contractId)
        if (!vault) throw new Error("This vault is not in the Astral registry.")

        const client = createTreasuryClient({ contractId })
        const [membersTx, thresholdTx, proposals, balanceEntries] =
          await Promise.all([
            client.get_members(),
            client.get_threshold(),
            fetchTreasuryProposals(contractId),
            Promise.all(
              config.assets.map(async (asset) => {
                try {
                  return [
                    asset.contractId,
                    {
                      value: await fetchTreasuryBalance(
                        contractId,
                        asset.contractId
                      ),
                    },
                  ] as const
                } catch (balanceError) {
                  return [
                    asset.contractId,
                    {
                      value: null,
                      error:
                        balanceError instanceof Error
                          ? balanceError.message
                          : `Unable to load ${asset.code} balance.`,
                    },
                  ] as const
                }
              })
            ),
          ])
        if (controller.signal.aborted) return
        setDetailsResult({
          contractId,
          details: {
            vault,
            onChainMembers: membersTx.result,
            threshold: thresholdTx.result,
            balances: Object.fromEntries(balanceEntries),
            proposals,
          },
        })
      } catch (loadError) {
        if (controller.signal.aborted) return
        setDetailsResult({
          contractId,
          error:
            loadError instanceof Error
              ? loadError.message
              : "Unable to load vault details.",
        })
      }
    }

    void load()
    return () => controller.abort()
  }, [contractId, config.assets])

  const pendingProposals =
    details?.proposals.filter((proposal) => !proposal.executed) ?? []
  const tabs: { id: TabId; label: string }[] = [
    { id: "assets", label: "Assets" },
    { id: "members", label: "Members & roles" },
    { id: "policies", label: "Policies" },
    { id: "automation", label: "Automation" },
  ]

  return (
    <section className="flex w-full flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-3 -ml-2"
          render={<Link to="/vault" />}
        >
          <ArrowLeft className="mr-1.5 size-4" />
          All vaults
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Badge variant="secondary">
                {config.network === "testnet"
                  ? "Stellar Testnet"
                  : "Stellar Mainnet"}
              </Badge>
              {details && (
                <Badge variant="outline">
                  {details.threshold} of {details.onChainMembers.length}{" "}
                  approvals
                </Badge>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {details?.vault.name ?? (loading ? "Loading vault..." : "Vault")}
            </h1>
            <p className="mt-1.5 font-mono text-xs text-muted-foreground">
              {formatAddress(contractId, 8, 8)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={loading || !details}
              render={<Link to={`/vaults/${contractId}/deposit`} />}
            >
              <ArrowDownToLine className="mr-2 size-4" />
              Deposit
            </Button>
            <Button
              size="sm"
              disabled={loading || !details}
              render={<Link to={`/vaults/${contractId}/withdraw`} />}
            >
              <ArrowUpFromLine className="mr-2 size-4" />
              Propose withdrawal
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Unable to open vault</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" />
          Reading registry and on-chain vault state...
        </div>
      ) : details ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard
              label="Members"
              value={details.onChainMembers.length.toString()}
              subtext="Fixed on-chain member set"
              icon={<Users className="size-4" />}
            />
            <SummaryCard
              label="Approval threshold"
              value={`${details.threshold} of ${details.onChainMembers.length}`}
              subtext="Unique member approvals"
              icon={<ShieldCheck className="size-4" />}
            />
            <SummaryCard
              label="Pending withdrawals"
              value={pendingProposals.length.toString()}
              subtext="Waiting for threshold"
              icon={<ArrowUpFromLine className="size-4" />}
            />
            <SummaryCard
              label="Created"
              value={new Intl.DateTimeFormat(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              }).format(new Date(details.vault.created_at))}
              subtext={
                <a
                  href={getExplorerTxUrl(details.vault.transaction_hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  View transaction <ExternalLink className="size-3" />
                </a>
              }
              icon={<Check className="size-4" />}
            />
          </section>

          <div>
            <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
                    tab === item.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {tab === "assets" && (
            <AssetsTab
              assets={config.assets}
              balances={details.balances}
              proposals={details.proposals}
            />
          )}
          {tab === "members" && <MembersTab details={details} />}
          {tab === "policies" && <UnsupportedTab kind="policy" />}
          {tab === "automation" && <UnsupportedTab kind="automation" />}
        </>
      ) : null}
    </section>
  )
}

function SummaryCard({
  label,
  value,
  subtext,
  icon,
}: {
  label: string
  value: string
  subtext: ReactNode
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
        <p className="mt-1 text-xs text-muted-foreground">{subtext}</p>
      </CardContent>
    </Card>
  )
}

function AssetsTab({
  assets,
  balances,
  proposals,
}: {
  assets: VaultAsset[]
  balances: Record<string, { value: bigint | null; error?: string }>
  proposals: Awaited<ReturnType<typeof fetchTreasuryProposals>>
}) {
  const assetName = (tokenId: string) =>
    assets.find((asset) => asset.contractId === tokenId)?.code ??
    formatAddress(tokenId)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Vault assets</CardTitle>
          <CardDescription>
            Balances are read directly from the vault contract.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {assets.map((asset) => {
            const balance = balances[asset.contractId]
            return (
              <div
                key={asset.contractId}
                className="flex items-center justify-between gap-3 rounded-lg px-3 py-3 hover:bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                    {asset.code}
                  </div>
                  <div>
                    <p className="font-medium">{asset.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {asset.code}
                    </p>
                  </div>
                </div>
                <div className="text-right font-medium tabular-nums">
                  {balance?.value !== null && balance?.value !== undefined
                    ? formatTokenAmount(balance.value, asset.decimals)
                    : `Unavailable${balance?.error ? `: ${balance.error}` : ""}`}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Withdrawal proposals</CardTitle>
          <CardDescription>
            On-chain status and approval progress.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {proposals.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No withdrawal proposals yet.
            </p>
          ) : (
            <ul className="divide-y">
              {proposals
                .slice()
                .reverse()
                .slice(0, 5)
                .map((proposal) => (
                  <li key={proposal.id} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium">
                        Proposal #{proposal.id}
                      </span>
                      <Badge
                        variant={proposal.executed ? "secondary" : "outline"}
                      >
                        {proposal.executed ? "Executed" : "Pending"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatTokenAmount(proposal.amount)}{" "}
                      {assetName(proposal.token)} to{" "}
                      {formatAddress(proposal.to)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {proposal.approvals.length} approval
                      {proposal.approvals.length === 1 ? "" : "s"}
                    </p>
                  </li>
                ))}
            </ul>
          )}
          <Separator className="my-3" />
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            render={<Link to="/consensus" />}
          >
            Review approvals
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function MembersTab({ details }: { details: VaultDetails }) {
  const onChainSet = new Set(details.onChainMembers)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vault members</CardTitle>
        <CardDescription>
          The contract enforces member addresses. Names and role labels come
          from the off-chain registry and do not grant different permissions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {details.vault.members.map((member) => (
          <div
            key={member.address}
            className="flex flex-col justify-between gap-3 rounded-lg border p-4 sm:flex-row sm:items-center"
          >
            <div>
              <p className="font-medium">{member.name}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {formatAddress(member.address, 8, 8)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="capitalize">
                {member.role}
              </Badge>
              <Badge
                variant={
                  onChainSet.has(member.address) ? "secondary" : "destructive"
                }
              >
                {onChainSet.has(member.address)
                  ? "On-chain member"
                  : "Registry mismatch"}
              </Badge>
            </div>
          </div>
        ))}
        <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Adding or removing members is not supported by this vault contract.
          Create a new vault to change the member set.
        </div>
      </CardContent>
    </Card>
  )
}

function UnsupportedTab({ kind }: { kind: "policy" | "automation" }) {
  const isPolicy = kind === "policy"
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isPolicy ? "Spending policies" : "Treasury automation"}
        </CardTitle>
        <CardDescription>
          {isPolicy
            ? "Configure guardrails for how vault assets can be used."
            : "Schedule and monitor recurring treasury actions."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-dashed p-8 text-center">
          <p className="font-medium">
            {isPolicy
              ? "Policies are not available yet"
              : "Automation is not available yet"}
          </p>
          <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            The current vault contract only supports token deposits and
            threshold-approved withdrawals. This view does not represent
            on-chain controls.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
