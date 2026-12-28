import { useEffect, useMemo, useState, type ReactNode } from "react"
import { Link, useParams } from "react-router-dom"
import { useAddress, useKitActions } from "@stellar-wallets-kit/react"
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  LoaderCircle,
  Plus,
  ShieldAlert,
} from "lucide-react"

import { AssetIcon } from "@/components/asset-icon"
import { CopyButton } from "@/components/copy-button"
import { SuccessIcon } from "@/components/success-icon"
import { VaultAutomationsTab } from "@/components/vault-automations-tab"
import { VaultPolicyTab } from "@/components/vault-policy-tab"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createTreasuryClient,
  fetchMaxWithdrawalAmount,
  fetchTreasuryBalance,
  fetchTreasuryProposals,
  formatAddress,
  formatTokenAmount,
  formatWithdrawalCap,
  getExplorerTxUrl,
  getTreasuryConfig,
  formatTreasuryError,
  isUnlimitedWithdrawalCap,
  isValidStellarAccount,
  type VaultAsset,
} from "@/lib/treasury"
import {
  fetchVaultRegistry,
  updateVaultMembers,
  type VaultMember,
  type VaultRecord,
} from "@/lib/vault-api"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type TabId = "assets" | "policies" | "automation"

type VaultDetails = {
  vault: VaultRecord
  onChainMembers: string[]
  threshold: number
  maxWithdrawalAmount: bigint | null
  policyError: string | null
  balances: Record<string, { value: bigint | null; error?: string }>
  proposals: Awaited<ReturnType<typeof fetchTreasuryProposals>>
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value))
}

function roleBadgeClasses(role: VaultMember["role"]) {
  if (role === "admin") {
    return "bg-info-container text-on-info-container"
  }
  if (role === "treasurer") {
    return "bg-type-send-bg text-type-send-text"
  }
  return "bg-surface-container-low text-muted-foreground"
}

function roleLabel(role: VaultMember["role"]) {
  if (role === "admin") return "Admin"
  if (role === "treasurer") return "Treasurer"
  return "Signer"
}

export function VaultDetailPage() {
  const address = useAddress()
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
        const [membersTx, thresholdTx, proposals, policyResult, balanceEntries] =
          await Promise.all([
            client.get_members(),
            client.get_threshold(),
            fetchTreasuryProposals(contractId),
            fetchMaxWithdrawalAmount(contractId)
              .then((value) => ({ value, error: null as string | null }))
              .catch((caught) => ({
                value: null as bigint | null,
                error:
                  caught instanceof Error
                    ? caught.message
                    : "Policy method unavailable on this contract.",
              })),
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
            maxWithdrawalAmount: policyResult.value,
            policyError: policyResult.error,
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

  const networkLabel =
    config.network === "testnet" ? "Stellar Testnet" : "Stellar Mainnet"
  const totalAssetValue = details
    ? config.assets.reduce((total, asset) => {
        const balance = details.balances[asset.contractId]?.value
        return balance === null || balance === undefined
          ? total
          : total + Number(balance) / 10 ** asset.decimals * asset.usdPrice
      }, 0)
    : null
  const hasBalanceError = details
    ? config.assets.some((asset) => details.balances[asset.contractId]?.value == null)
    : false
  const pendingProposals =
    details?.proposals.filter((proposal) => !proposal.executed) ?? []

  const tabs: { id: TabId; label: string }[] = [
    { id: "assets", label: "Assets & Roles" },
    { id: "policies", label: "Policies" },
    { id: "automation", label: "Automations" },
  ]

  return (
    <section className="flex w-full flex-col gap-6">
      {/* Header block */}
      <div className="flex flex-col gap-2">
        <Link
          to="/vault"
          className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-info transition-colors hover:underline"
        >
          <ArrowLeft className="size-3.5" />
          All Vaults
        </Link>

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                {details?.vault.name ??
                  (loading ? "Loading vault..." : "Vault")}
              </h1>
              {details && (
                <Badge className="h-6 rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">
                  {details.threshold}-of-{details.onChainMembers.length} Signers
                </Badge>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-mono">
                {formatAddress(contractId, 6, 6)}
                <CopyButton value={contractId} label="Copy vault contract ID" />
              </span>
              <span aria-hidden="true">·</span>
              <span>{networkLabel}</span>
              {details && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Created {formatDate(details.vault.created_at)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              size="lg"
              variant="outline"
              disabled={loading || !details}
              className="bg-card px-4 font-semibold"
              render={<Link to={`/vaults/${contractId}/withdraw`} />}
            >
              <ArrowUpRight className="size-4" />
              Withdraw
            </Button>
            <Button
              size="lg"
              disabled={loading || !details}
              className="px-4 font-semibold"
              render={<Link to={`/vaults/${contractId}/deposit`} />}
            >
              <ArrowDownLeft className="size-4" />
              Deposit Asset
            </Button>
          </div>
        </div>
      </div>

      {/* Horizontal pill tabs with bottom divider */}
      <div className="border-b border-border pb-3">
        <div
          role="tablist"
          aria-label="Vault sections"
          className="flex flex-wrap items-center gap-1"
        >
          {tabs.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors duration-120 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "font-medium text-muted-foreground hover:bg-surface-container-low hover:text-foreground"
                )}
              >
                {item.label}
              </button>
            )
          })}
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
      ) : details && address && details.onChainMembers.includes(address) ? (
        <>
          {/* 4 KPI Summary Cards */}
          <section
            aria-label="Vault metrics"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <KpiCard
              label="Total Asset Value Held"
              value={
                totalAssetValue !== null && !hasBalanceError
                  ? new Intl.NumberFormat(undefined, {
                      style: "currency",
                      currency: "USD",
                      maximumFractionDigits: 2,
                    }).format(totalAssetValue)
                  : "—"
              }
              footer={
                hasBalanceError
                  ? "Unable to fetch balance"
                  : `${config.assets.length} assets included`
              }
            />
            <KpiCard
              label="Max Withdrawal Cap"
              value={
                details.maxWithdrawalAmount !== null
                  ? formatWithdrawalCap(details.maxWithdrawalAmount)
                  : "Unavailable"
              }
              footer={
                <button
                  type="button"
                  onClick={() => setTab("policies")}
                  className="inline-flex items-center gap-1 font-semibold text-info hover:underline"
                >
                  {details.maxWithdrawalAmount === null
                    ? "Legacy contract"
                    : isUnlimitedWithdrawalCap(details.maxWithdrawalAmount)
                      ? "Configure cap"
                      : "Manage policy"}
                  <ArrowRight className="size-3.5" />
                </button>
              }
            />
            <KpiCard
              label="Pending Withdrawals"
              value={pendingProposals.length.toString()}
              footer={
                <Link
                  to="/consensus"
                  className="inline-flex items-center gap-1 font-semibold text-info hover:underline"
                >
                  Review Queue
                  <ArrowRight className="size-3.5" />
                </Link>
              }
            />
            <KpiCard
              label="Signer Quorum"
              value={`${details.threshold} of ${details.onChainMembers.length}`}
              footer={
                <a
                  href={getExplorerTxUrl(details.vault.transaction_hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-info hover:underline"
                >
                  Creation Tx
                  <ExternalLink className="size-3" />
                </a>
              }
            />
          </section>

          {tab === "assets" && (
            <AssetsAndRolesTab
              contractId={contractId}
              assets={config.assets}
              details={details}
              onMembersUpdated={(vault) =>
                setDetailsResult((current) =>
                  current?.contractId === contractId && current.details
                    ? {
                        ...current,
                        details: {
                          ...current.details,
                          vault,
                          onChainMembers: vault.members.map(
                            (member) => member.address
                          ),
                          threshold: vault.threshold,
                        },
                      }
                    : current
                )
              }
            />
          )}
          {tab === "policies" && (
            <VaultPolicyTab
              contractId={contractId}
              onChainMembers={details.onChainMembers}
              threshold={details.threshold}
              initialPolicy={details.maxWithdrawalAmount}
              policyError={details.policyError}
              onPolicyUpdated={(amount) =>
                setDetailsResult((current) =>
                  current?.contractId === contractId && current.details
                    ? {
                        ...current,
                        details: {
                          ...current.details,
                          maxWithdrawalAmount: amount,
                          policyError: null,
                        },
                      }
                    : current
                )
              }
            />
          )}
          {tab === "automation" && (
            <VaultAutomationsTab
              contractId={contractId}
              vaultName={details.vault.name}
              assets={config.assets}
              onChainMembers={details.onChainMembers}
              threshold={details.threshold}
              maxWithdrawalAmount={details.maxWithdrawalAmount}
            />
          )}
        </>
      ) : details ? (
        <Alert>
          <ShieldAlert />
          <AlertTitle>Vault access restricted</AlertTitle>
          <AlertDescription>
            Connect a wallet that is a current on-chain member of this vault to
            view its Astral dashboard.
          </AlertDescription>
        </Alert>
      ) : null}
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

function AssetsAndRolesTab({
  contractId,
  assets,
  details,
  onMembersUpdated,
}: {
  contractId: string
  assets: VaultAsset[]
  details: VaultDetails
  onMembersUpdated: (vault: VaultRecord) => void
}) {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const [memberName, setMemberName] = useState("")
  const [memberAddress, setMemberAddress] = useState("")
  const [memberRole, setMemberRole] = useState<VaultMember["role"]>("signer")
  const [addingMember, setAddingMember] = useState(false)
  const [memberError, setMemberError] = useState<string | null>(null)
  const [memberSuccess, setMemberSuccess] = useState<string | null>(null)
  const [memberFormOpen, setMemberFormOpen] = useState(false)
  const canAddMember = !!address && details.onChainMembers.includes(address)
  const addMember = async () => {
    setMemberError(null)
    setMemberSuccess(null)
    const normalizedAddress = memberAddress.trim()
    const normalizedName = memberName.trim()
    if (!canAddMember || !address) {
      setMemberError("Connect a current vault member wallet to add a member.")
      return
    }
    if (!isValidStellarAccount(normalizedAddress) || !normalizedName) {
      setMemberError("Enter a valid Stellar account address and member name.")
      return
    }
    if (details.onChainMembers.includes(normalizedAddress)) {
      setMemberError("That account is already a vault member.")
      return
    }
    if (details.onChainMembers.length >= 100) {
      setMemberError("This vault has reached the 100 member limit.")
      return
    }
    setAddingMember(true)
    try {
      const client = createTreasuryClient({
        contractId,
        publicKey: address,
        signTransaction: (xdr, options) => signTransaction(xdr, options),
      })
      const tx = await client.add_member({
        proposer: address,
        member: normalizedAddress,
      })
      if (tx.result.isErr()) throw new Error(tx.result.unwrapErr().message)
      const sent = await tx.signAndSend()
      if (sent.result.isErr()) throw new Error(sent.result.unwrapErr().message)
      const members = await client.get_members()
      const metadata = [
        ...details.vault.members,
        { address: normalizedAddress, name: normalizedName, role: memberRole },
      ]
      const updatedVault = await updateVaultMembers(contractId, metadata)
      if (members.result.length !== updatedVault.members.length) {
        throw new Error(
          "The on-chain member update succeeded, but registry verification failed. Refresh the page to retry syncing labels."
        )
      }
      onMembersUpdated(updatedVault)
      setMemberName("")
      setMemberAddress("")
      setMemberRole("signer")
      setMemberSuccess(`${normalizedName} was added to the vault.`)
    } catch (error) {
      setMemberError(formatTreasuryError(error))
    } finally {
      setAddingMember(false)
    }
  }
  const onChainSet = new Set(details.onChainMembers)
  const assetCode = (tokenId: string) =>
    assets.find((asset) => asset.contractId === tokenId)?.code ??
    formatAddress(tokenId)

  const recentProposals = details.proposals.slice().reverse().slice(0, 5)

  return (
    <div className="flex flex-col gap-8">
      {/* Main 2-column Stitch grid */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,0.85fr)]">
        {/* Left: Vault Assets Table */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
              Vault Assets
            </h2>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
              render={<Link to={`/vaults/${contractId}/deposit`} />}
            >
              + Deposit
            </Button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-container-low">
                    <th className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Asset
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Token Contract
                    </th>
                    <th className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {assets.map((asset) => {
                    const balance = details.balances[asset.contractId]
                    return (
                      <tr
                        key={asset.contractId}
                        className="transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
                      >
                        <td className="px-5 py-4 align-middle">
                          <div className="flex items-center gap-3">
                            <AssetIcon
                              code={asset.code}
                              className="size-7 text-[11px]"
                            />
                            <div>
                              <div className="font-heading text-sm font-bold text-foreground">
                                {asset.code}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {asset.name}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4 align-middle">
                          <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                            {formatAddress(asset.contractId, 6, 4)}
                            <CopyButton
                              value={asset.contractId}
                              label={`Copy ${asset.code} contract ID`}
                            />
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right align-middle">
                          {balance?.value !== null &&
                          balance?.value !== undefined ? (
                            <span className="font-heading text-sm font-bold text-foreground tabular-nums">
                              {formatTokenAmount(balance.value, asset.decimals)}{" "}
                              <span className="text-xs font-medium text-muted-foreground">
                                {asset.code}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-destructive">
                              {balance?.error ?? "Unavailable"}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Members & Roles List */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
              Members &amp; Roles
            </h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg bg-card px-3 text-xs font-semibold"
              onClick={() => {
                setMemberError(null)
                setMemberSuccess(null)
                setMemberFormOpen(true)
              }}
              aria-haspopup="dialog"
            >
              <Plus className="size-3.5" />
              Add member
            </Button>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <ul className="divide-y divide-border">
              {details.vault.members.map((member) => {
                const verified = onChainSet.has(member.address)
                return (
                  <li
                    key={member.address}
                    className="flex items-center justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-heading text-sm font-semibold text-foreground">
                          {member.name}
                        </span>
                        {!verified && (
                          <span title="Registry mismatch — address not found on-chain">
                            <ShieldAlert className="size-3.5 text-destructive" />
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 font-mono text-xs text-muted-foreground">
                        <span>{formatAddress(member.address, 4, 4)}</span>
                        <CopyButton
                          value={member.address}
                          label={`Copy ${member.name}'s address`}
                        />
                      </div>
                    </div>
                    <Badge
                      className={cn(
                        "h-6 shrink-0 rounded-md border-transparent px-2.5 text-xs font-semibold",
                        verified
                          ? roleBadgeClasses(member.role)
                          : "bg-error-container text-on-error-container"
                      )}
                    >
                      {verified ? roleLabel(member.role) : "Mismatch"}
                    </Badge>
                  </li>
                )
              })}
            </ul>
          </div>
          <Dialog open={memberFormOpen} onOpenChange={setMemberFormOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-heading text-lg font-bold">
                  Add a vault member
                </DialogTitle>
              </DialogHeader>
              <div className="grid gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="new-member-name">Name</Label>
                  <Input
                    id="new-member-name"
                    value={memberName}
                    onChange={(event) => setMemberName(event.target.value)}
                    maxLength={80}
                    placeholder="Member name"
                    disabled={addingMember}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="new-member-address">
                    Stellar account address
                  </Label>
                  <Input
                    id="new-member-address"
                    value={memberAddress}
                    onChange={(event) => setMemberAddress(event.target.value)}
                    placeholder="G..."
                    disabled={addingMember}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="new-member-role">Role label</Label>
                  <Select
                    value={memberRole}
                    onValueChange={(value) =>
                      value && setMemberRole(value as VaultMember["role"])
                    }
                    disabled={addingMember}
                  >
                    <SelectTrigger id="new-member-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="signer">Signer</SelectItem>
                      <SelectItem value="treasurer">Treasurer</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {memberError && (
                  <p role="alert" className="text-xs text-destructive">
                    {memberError}
                  </p>
                )}
                {memberSuccess && (
                  <p
                    role="status"
                    className="flex items-center gap-2 rounded-lg border border-success/20 bg-success-container/70 px-3 py-2 text-xs font-medium text-on-success-container"
                  >
                    <SuccessIcon className="size-7 shrink-0" />
                    {memberSuccess}
                  </p>
                )}
                <Button
                  onClick={() => void addMember()}
                  disabled={
                    !canAddMember ||
                    addingMember ||
                    details.onChainMembers.length >= 100
                  }
                >
                  {addingMember ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <ArrowRight className="size-4" />
                  )}
                  {addingMember ? "Adding member..." : "Add member"}
                </Button>
                {!address && (
                  <p className="text-xs text-muted-foreground">
                    Connect a vault member wallet to continue.
                  </p>
                )}
                {address && !canAddMember && (
                  <p className="text-xs text-muted-foreground">
                    The connected wallet is not an on-chain member of this
                    vault.
                  </p>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Recent Withdrawal Proposals for this vault */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold tracking-tight text-foreground">
            Recent Withdrawal Proposals
          </h2>
          <Link
            to="/consensus"
            className="inline-flex items-center gap-1 text-xs font-semibold text-info hover:underline"
          >
            View all in Consensus
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {recentProposals.length === 0 ? (
            <Empty className="min-h-36 rounded-none border-0 px-5 py-8">
              <EmptyHeader>
                <EmptyTitle>No withdrawal proposals yet</EmptyTitle>
                <EmptyDescription>
                  No withdrawal proposals created for this vault yet.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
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
                      Recipient
                    </th>
                    <th className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentProposals.map((proposal) => (
                    <tr
                      key={proposal.id}
                      className="transition-colors duration-120 ease-out hover:bg-surface-container-low/45"
                    >
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-foreground">
                        #{proposal.id}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center rounded-md bg-type-send-bg px-2 py-0.5 text-xs font-semibold text-type-send-text">
                          send
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-foreground tabular-nums">
                        {formatTokenAmount(proposal.amount)}{" "}
                        {assetCode(proposal.token)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                          {formatAddress(proposal.to, 6, 4)}
                          <CopyButton
                            value={proposal.to}
                            label="Copy recipient address"
                          />
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {proposal.executed ? (
                          <Badge className="rounded-md border-transparent bg-success-container px-2.5 text-xs font-semibold text-on-success-container">
                            Executed
                          </Badge>
                        ) : proposal.approvals.length >= details.threshold ? (
                          <Badge className="rounded-md border-transparent bg-info-container px-2.5 text-xs font-semibold text-on-info-container tabular-nums">
                            Ready ({proposal.approvals.length}/
                            {details.threshold})
                          </Badge>
                        ) : (
                          <Badge className="rounded-md border-transparent bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container tabular-nums">
                            Quorum ({proposal.approvals.length}/
                            {details.threshold})
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
