"use client"

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Clock3,
  ExternalLink,
  LayoutDashboard,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { parseError } from "@stellar-wallets-kit/kit"
import {
  KitConnectButton,
  useAddress,
  useKitActions,
  useNetwork,
} from "@stellar-wallets-kit/react"
import * as StellarSdk from "@stellar/stellar-sdk"
import Link from "next/link"
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react"

import {
  config,
  establishUsdcTrustline,
  horizon,
  treasuryContractId,
  USDC,
} from "@/lib/stellar"
import {
  getTreasuryClient,
  getTreasuryEvents,
  getTreasurySnapshot,
  type TreasuryEvent,
} from "@/lib/treasury"

type Screen = "overview" | "deposit" | "withdraw" | "transactions"

const networkMismatchMessage =
  "Switch your wallet to Stellar Testnet and try again."

const navigation: {
  href: string
  label: string
  icon: typeof LayoutDashboard
}[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/deposit", label: "Deposit", icon: ArrowDownLeft },
  { href: "/dashboard/withdraw", label: "Withdraw", icon: ArrowUpRight },
  { href: "/dashboard/transactions", label: "Transactions", icon: Clock3 },
]

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : parseError(error).message
}

function parseAmount(value: string) {
  const match = /^(0|[1-9]\d*)(?:\.(\d{1,7}))?$/.exec(value.trim())
  if (!match) {
    throw new Error("Enter a positive amount with up to 7 decimal places.")
  }

  const fraction = (match[2] ?? "").padEnd(USDC.decimals, "0")
  const amount =
    BigInt(match[1]) * BigInt(10) ** BigInt(USDC.decimals) +
    BigInt(fraction || "0")
  if (amount <= BigInt(0)) throw new Error("Amount must be greater than zero.")
  return amount
}

function formatAmount(value: bigint) {
  const scale = BigInt(10) ** BigInt(USDC.decimals)
  const whole = new Intl.NumberFormat("en-US").format(value / scale)
  const fraction = (value % scale)
    .toString()
    .padStart(USDC.decimals, "0")
    .replace(/0+$/, "")
  return fraction ? `${whole}.${fraction}` : whole
}

function shortAddress(address: string) {
  return `${address.slice(0, 5)}…${address.slice(-5)}`
}

export function TreasuryApp({ screen }: { screen: Screen }) {
  const address = useAddress() ?? ""
  const network = useNetwork()
  const { signTransaction } = useKitActions()
  const [owner, setOwner] = useState("")
  const [balance, setBalance] = useState<bigint | null>(null)
  const [events, setEvents] = useState<TreasuryEvent[]>([])
  const [trustlineStatus, setTrustlineStatus] = useState<{
    address: string
    hasTrustline: boolean
  } | null>(null)
  const [amount, setAmount] = useState("")
  const [recipient, setRecipient] = useState<{
    address: string
    value: string
  } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const refresh = useCallback(async () => {
    if (!treasuryContractId) return

    try {
      const [snapshot, latestEvents] = await Promise.all([
        getTreasurySnapshot(USDC.contractId),
        getTreasuryEvents(),
      ])
      setOwner(snapshot.owner)
      setBalance(snapshot.balance)
      setEvents(latestEvents)

      if (address) {
        const account = await horizon.loadAccount(address)
        setTrustlineStatus({
          address,
          hasTrustline: account.balances.some(
            (entry) =>
              entry.asset_type !== "native" &&
              entry.asset_type !== "liquidity_pool_shares" &&
              entry.asset_code === USDC.code &&
              entry.asset_issuer === USDC.issuer
          ),
        })
      }
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }, [address])

  useEffect(() => {
    void Promise.resolve().then(() => refresh())
  }, [refresh])

  const recipientAddress =
    recipient?.address === address ? recipient.value : address
  const hasTrustline =
    trustlineStatus?.address === address && trustlineStatus.hasTrustline
  const networkMismatch = address !== "" && network !== config.networkPassphrase

  const sign = async (xdr: string) => {
    if (!address) throw new Error("Connect your wallet first.")
    if (network !== config.networkPassphrase) {
      throw new Error(networkMismatchMessage)
    }
    const result = await signTransaction(xdr, {
      networkPassphrase: config.networkPassphrase,
      address,
    })
    if (!result.signedTxXdr)
      throw new Error("Wallet did not return a signed transaction.")
    return result.signedTxXdr
  }

  const runTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError("")
    setNotice("")

    try {
      if (!address) throw new Error("Connect your wallet first.")
      if (!treasuryContractId) {
        throw new Error("The treasury contract ID has not been configured.")
      }
      const amountInStroops = parseAmount(amount)
      const client = await getTreasuryClient(address, async (xdr) => ({
        signedTxXdr: await sign(xdr),
      }))

      if (screen === "deposit") {
        if (!hasTrustline) {
          throw new Error("Establish the USDC trustline before depositing.")
        }
        const transaction = await client.deposit({
          token: USDC.contractId,
          from: address,
          amount: amountInStroops,
        })
        await transaction.signAndSend()
        setNotice("Deposit confirmed on Stellar Testnet.")
      } else {
        if (address !== owner) {
          throw new Error("Only the treasury owner can withdraw.")
        }
        if (!StellarSdk.StrKey.isValidEd25519PublicKey(recipientAddress)) {
          throw new Error("Enter a valid Stellar account address.")
        }
        const transaction = await client.withdraw({
          token: USDC.contractId,
          to: recipientAddress,
          amount: amountInStroops,
        })
        await transaction.signAndSend()
        setNotice("Withdrawal confirmed on Stellar Testnet.")
      }

      setAmount("")
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const createTrustline = async () => {
    setBusy(true)
    setError("")
    setNotice("")
    try {
      if (!address) throw new Error("Connect your wallet first.")
      const hash = await establishUsdcTrustline(address, sign)
      setNotice(`USDC trustline confirmed. Transaction ${hash.slice(0, 10)}…`)
      await refresh()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const isOwner = address !== "" && address === owner
  const pageTitle = {
    overview: "Treasury overview",
    deposit: "Deposit USDC",
    withdraw: "Withdraw USDC",
    transactions: "Transactions",
  }[screen]

  return (
    <div className="min-h-screen bg-[#f7f8fa] text-slate-950">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-[#101a2d] px-5 py-6 text-white lg:flex">
        <Link href="/dashboard" className="mb-12 flex items-center gap-3 px-2">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#b9f1ce] text-[#12281d]">
            <ShieldCheck className="size-5" />
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight">astral</div>
            <div className="text-xs text-slate-400">Treasury</div>
          </div>
        </Link>

        <div className="mb-3 px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
          Workspace
        </div>
        <nav className="space-y-1">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/dashboard"
                ? screen === "overview"
                : href.endsWith(screen)
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                  active
                    ? "bg-white/10 font-medium text-white"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            )
          })}
        </nav>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <span className="size-2 rounded-full bg-[#82e7a5]" />
            Stellar Testnet
          </div>
          <p className="mt-2 text-xs leading-5 text-slate-400">
            Test assets have no monetary value. The network may reset.
          </p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="flex h-[76px] items-center justify-between border-b border-slate-200 bg-white px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-[#e6f7ec] text-[#2e7b4a] lg:hidden">
              <ShieldCheck className="size-5" />
            </div>
            <span className="text-sm font-medium text-slate-500">Astral</span>
            <span className="text-slate-300">/</span>
            <span className="text-sm font-semibold">{pageTitle}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-[#edf8f0] px-3 py-2 text-xs font-medium text-[#2e7b4a] sm:inline-flex">
              <span className="size-1.5 rounded-full bg-[#46af69]" />
              Testnet
            </span>
            <KitConnectButton />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-[#59856a] uppercase">
                Basic treasury
              </p>
              <h1 className="text-3xl font-semibold tracking-tight">
                {pageTitle}
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                Manage your USDC treasury with owner-authorized withdrawals and
                on-chain activity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="size-4" />
              Refresh
            </button>
          </div>

          {!treasuryContractId && (
            <Notice tone="warning">
              Treasury contract is not configured. Set{" "}
              <code>NEXT_PUBLIC_TREASURY_CONTRACT_ID</code> to use this
              dashboard.
            </Notice>
          )}
          {error && error !== networkMismatchMessage && (
            <Notice tone="error">{error}</Notice>
          )}
          {networkMismatch && (
            <Notice tone="error">{networkMismatchMessage}</Notice>
          )}
          {notice && <Notice tone="success">{notice}</Notice>}

          {screen === "overview" && (
            <Overview
              balance={balance}
              owner={owner}
              address={address}
              events={events}
              isOwner={isOwner}
            />
          )}
          {screen === "transactions" && <Transactions events={events} />}
          {(screen === "deposit" || screen === "withdraw") && (
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
              <form
                onSubmit={runTransaction}
                className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8"
              >
                <div className="mb-7 flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl bg-[#edf8f0] text-[#32824f]">
                    {screen === "deposit" ? (
                      <ArrowDownLeft className="size-5" />
                    ) : (
                      <ArrowUpRight className="size-5" />
                    )}
                  </div>
                  <div>
                    <h2 className="font-semibold">
                      {screen === "deposit" ? "Add funds" : "Send funds"}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {screen === "deposit"
                        ? "Transfer USDC into the treasury contract."
                        : "Withdraw USDC to a Stellar account."}
                    </p>
                  </div>
                </div>

                <label
                  className="mb-2 block text-sm font-medium"
                  htmlFor="amount"
                >
                  Amount
                </label>
                <div className="mb-6 flex items-center rounded-xl border border-slate-200 px-4 focus-within:border-[#72b78a] focus-within:ring-4 focus-within:ring-[#e5f5e9]">
                  <input
                    id="amount"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none"
                    required
                  />
                  <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold">
                    USDC
                  </span>
                </div>

                {screen === "withdraw" && (
                  <>
                    <label
                      className="mb-2 block text-sm font-medium"
                      htmlFor="recipient"
                    >
                      Recipient address
                    </label>
                    <input
                      id="recipient"
                      value={recipientAddress}
                      onChange={(event) =>
                        setRecipient({
                          address,
                          value: event.target.value.trim(),
                        })
                      }
                      placeholder="G..."
                      className="mb-6 h-12 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#72b78a] focus:ring-4 focus:ring-[#e5f5e9]"
                      required
                    />
                    {!isOwner && address && (
                      <p className="mb-5 text-sm text-amber-700">
                        Only the connected treasury owner can withdraw.
                      </p>
                    )}
                  </>
                )}

                {screen === "deposit" && address && !hasTrustline && (
                  <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    Your wallet needs a USDC trustline before it can deposit.
                    <button
                      type="button"
                      onClick={() => void createTrustline()}
                      disabled={busy || networkMismatch}
                      className="mt-3 block font-semibold underline underline-offset-2 disabled:opacity-50"
                    >
                      Establish USDC trustline
                    </button>
                  </div>
                )}

                <div className="mb-6 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm">
                  <span className="text-slate-500">Available in treasury</span>
                  <span className="font-semibold">
                    {balance === null ? "—" : `${formatAmount(balance)} USDC`}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={
                    busy ||
                    !address ||
                    networkMismatch ||
                    !treasuryContractId ||
                    (screen === "withdraw" && !isOwner) ||
                    (screen === "deposit" && !hasTrustline)
                  }
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#183a28] text-sm font-semibold text-white transition hover:bg-[#285c3e] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {busy && <LoaderCircle className="size-4 animate-spin" />}
                  {busy
                    ? "Waiting for confirmation…"
                    : screen === "deposit"
                      ? "Deposit USDC"
                      : "Withdraw USDC"}
                </button>
                {!address && (
                  <p className="mt-3 text-center text-xs text-slate-500">
                    Connect a Stellar wallet to continue.
                  </p>
                )}
              </form>

              <aside className="space-y-4">
                <InfoCard
                  icon={<ShieldCheck className="size-4" />}
                  title="On-chain authorization"
                  text={
                    screen === "withdraw"
                      ? "The contract checks the stored owner on every withdrawal. Frontend checks are not relied on for custody."
                      : "Deposits are permissionless. You authorize the token transfer from your wallet."
                  }
                />
                <InfoCard
                  icon={<CircleHelp className="size-4" />}
                  title="Testnet USDC"
                  text="Use USDC issued by Circle on Stellar Testnet. Testnet tokens have no monetary value."
                />
                {owner && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">
                      Treasury owner
                    </p>
                    <p className="mt-2 font-mono text-xs leading-5 break-all text-slate-700">
                      {owner}
                    </p>
                  </div>
                )}
              </aside>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function Overview({
  balance,
  owner,
  address,
  events,
  isOwner,
}: {
  balance: bigint | null
  owner: string
  address: string
  events: TreasuryEvent[]
  isOwner: boolean
}) {
  return (
    <>
      <section className="grid gap-5 md:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="relative overflow-hidden rounded-2xl bg-[#183a28] p-7 text-white sm:p-9">
          <div className="absolute -top-20 -right-14 size-64 rounded-full border border-white/10" />
          <div className="absolute -top-10 -right-4 size-44 rounded-full border border-white/10" />
          <div className="relative">
            <div className="flex items-center gap-2 text-sm text-[#c2e8cd]">
              <span className="size-2 rounded-full bg-[#88e6a2]" />
              Total treasury balance
            </div>
            <div className="mt-8 flex items-baseline gap-3">
              <span className="text-4xl font-semibold tracking-tight sm:text-5xl">
                {balance === null ? "—" : formatAmount(balance)}
              </span>
              <span className="text-lg text-[#c2e8cd]">USDC</span>
            </div>
            <p className="mt-3 text-sm text-[#b3d3bd]">
              Live balance from the Stellar Testnet contract
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/dashboard/deposit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#c4f0d0] px-4 py-2.5 text-sm font-semibold text-[#163323] hover:bg-white"
              >
                <ArrowDownLeft className="size-4" />
                Deposit
              </Link>
              <Link
                href="/dashboard/withdraw"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
              >
                <ArrowUpRight className="size-4" />
                Withdraw
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-semibold">Treasury access</h2>
            <ShieldCheck className="size-5 text-[#3a8b56]" />
          </div>
          <div className="border-b border-slate-100 pb-5">
            <p className="text-xs font-medium text-slate-500">Owner</p>
            <p className="mt-2 font-mono text-xs leading-5 break-all text-slate-700">
              {owner || "Loading owner…"}
            </p>
          </div>
          <div className="pt-5">
            <p className="text-xs font-medium text-slate-500">
              Connected wallet
            </p>
            {address ? (
              <p className="mt-2 flex items-center gap-2 text-sm font-medium">
                <span className="size-2 rounded-full bg-[#42ad63]" />
                {isOwner ? "Owner connected" : shortAddress(address)}
              </p>
            ) : (
              <p className="mt-2 text-sm text-slate-400">No wallet connected</p>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="font-semibold">Recent transactions</h2>
            <p className="mt-1 text-xs text-slate-500">
              Contract events currently available from the RPC provider
            </p>
          </div>
          <Link
            href="/dashboard/transactions"
            className="text-sm font-semibold text-[#387c4e] hover:underline"
          >
            View all
          </Link>
        </div>
        {events.length ? (
          <TransactionRows events={events.slice(0, 5)} />
        ) : (
          <EmptyTransactions />
        )}
      </section>
    </>
  )
}

function Transactions({ events }: { events: TreasuryEvent[] }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-6 py-5">
        <h2 className="font-semibold">On-chain activity</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Deposit and withdrawal events are queried from Stellar RPC. Providers
          generally retain contract events for about seven days.
        </p>
      </div>
      {events.length ? (
        <TransactionRows events={events} />
      ) : (
        <EmptyTransactions />
      )}
    </section>
  )
}

function TransactionRows({ events }: { events: TreasuryEvent[] }) {
  return (
    <div className="divide-y divide-slate-100">
      {events.map((event) => (
        <div
          key={`${event.transactionHash}-${event.kind}`}
          className="grid gap-3 px-6 py-4 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-center"
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex size-9 items-center justify-center rounded-full ${
                event.kind === "deposit"
                  ? "bg-[#edf8f0] text-[#32824f]"
                  : "bg-[#fff3e8] text-[#be6a2a]"
              }`}
            >
              {event.kind === "deposit" ? (
                <ArrowDownLeft className="size-4" />
              ) : (
                <ArrowUpRight className="size-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold capitalize">{event.kind}</p>
              <p className="mt-1 font-mono text-[11px] text-slate-400">
                {shortAddress(event.address)}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            {event.kind === "deposit" ? "From" : "To"}{" "}
            {shortAddress(event.address)}
          </p>
          <p
            className={`text-sm font-semibold ${
              event.kind === "deposit" ? "text-[#32824f]" : "text-slate-800"
            }`}
          >
            {event.kind === "deposit" ? "+" : "−"}
            {formatAmount(event.amount)} USDC
          </p>
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${event.transactionHash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#387c4e]"
          >
            Ledger {event.ledger}
            <ExternalLink className="size-3" />
          </a>
        </div>
      ))}
    </div>
  )
}

function EmptyTransactions() {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <ArrowLeftRight className="size-5" />
      </div>
      <p className="mt-4 text-sm font-semibold">No recent transactions</p>
      <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
        Deposits and withdrawals will appear here after they are confirmed on
        Stellar Testnet.
      </p>
    </div>
  )
}

function InfoCard({
  icon,
  title,
  text,
}: {
  icon: ReactNode
  title: string
  text: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span className="text-[#3a8b56]">{icon}</span>
        {title}
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">{text}</p>
    </div>
  )
}

function Notice({
  children,
  tone,
}: {
  children: ReactNode
  tone: "error" | "success" | "warning"
}) {
  const styles = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
  }[tone]
  const Icon = tone === "success" ? Check : CircleHelp
  return (
    <div
      className={`mb-5 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${styles}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}
