import { useEffect, useState } from "react"
import { Networks } from "@stellar-wallets-kit/kit"
import {
  useAddress,
  useKitModals,
  useKitState,
  useNetwork,
} from "@stellar-wallets-kit/react"
import {
  BarChart3,
  ChevronRight,
  Menu,
  Moon,
  Scale,
  Sun,
  Vault,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react"

import { useTheme } from "@/components/theme-provider"
import { cn } from "@/lib/utils"

export type NavItemId = "vault" | "consensus" | "analytics"

export interface NavItem {
  id: NavItemId
  label: string
  href: string
  description: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "vault",
    label: "Vault",
    href: "#vault",
    description: "Shared treasuries & allocations",
    icon: Vault,
  },
  {
    id: "consensus",
    label: "Consensus",
    href: "#consensus",
    description: "Quorum & approval workflows",
    icon: Scale,
  },
  {
    id: "analytics",
    label: "Analytics",
    href: "#analytics",
    description: "Inflows, outflows & auditing",
    icon: BarChart3,
  },
]

function getNetworkLabel(network: Networks): string {
  if (network === Networks.PUBLIC) return "Mainnet"
  if (network === Networks.TESTNET) return "Testnet"
  if (network === Networks.FUTURENET) return "Futurenet"
  return "Custom"
}

function formatAddress(address: string): string {
  return `${address.slice(0, 4)}...${address.slice(-4)}`
}

export interface NavbarProps {
  activeId?: NavItemId
  onNavigate?: (item: NavItem) => void
  consensusPendingCount?: number
  className?: string
}

export function Navbar({
  activeId,
  onNavigate,
  consensusPendingCount,
  className,
}: NavbarProps) {
  const { theme, setTheme } = useTheme()
  const address = useAddress()
  const network = useNetwork()
  const { modules } = useKitState()
  const { authModal, profileModal } = useKitModals()

  const [internalActive, setInternalActive] = useState<NavItemId>("vault")
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [walletBusy, setWalletBusy] = useState(false)

  const currentActive = activeId ?? internalActive
  const networkLabel = getNetworkLabel(network)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false)
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [menuOpen])

  const handleNavClick = (item: NavItem) => {
    if (activeId === undefined) {
      setInternalActive(item.id)
    }
    onNavigate?.(item)
    setMenuOpen(false)
  }

  const handleToggleTheme = () => {
    const resolvedDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches)

    setTheme(resolvedDark ? "light" : "dark")
  }

  const handleWalletClick = async () => {
    if (walletBusy || modules.length === 0) return
    setWalletBusy(true)

    try {
      if (address) {
        await profileModal()
      } else {
        await authModal()
      }
    } catch {
      // User closed or cancelled the wallet modal.
    } finally {
      setWalletBusy(false)
    }
  }

  const showPendingBadge =
    typeof consensusPendingCount === "number" && consensusPendingCount > 0

  return (
    <header
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center px-3 pt-3 sm:px-5 sm:pt-4",
        className
      )}
    >
      <nav
        aria-label="Primary navigation"
        className={cn(
          "pointer-events-auto relative flex w-full max-w-4xl items-center justify-between gap-2 rounded-full border py-1.5 pr-2 pl-3 transition-[box-shadow,background-color,border-color,transform] duration-300 ease-out md:w-auto md:justify-center md:gap-2",
          // Frosted liquid-glass pill aligned with Astral design tokens
          "border-[#E2DFEA] bg-white/[0.84] text-[#1E1B4B] backdrop-blur-xl backdrop-saturate-[180%]",
          "dark:border-[#353438] dark:bg-[#1C1B1F]/[0.82] dark:text-[#E5E1E6]",
          scrolled
            ? "shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_14px_34px_rgba(30,27,75,0.1),0_3px_10px_rgba(30,27,75,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_40px_rgba(0,0,0,0.52)]"
            : "shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_8px_24px_rgba(30,27,75,0.06),0_2px_6px_rgba(30,27,75,0.03)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_10px_28px_rgba(0,0,0,0.4)]"
        )}
      >
        {/* Brand */}
        <a
          href="#top"
          onClick={() => setMenuOpen(false)}
          className="flex shrink-0 items-center gap-2 rounded-full px-1 py-1 pr-2 outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-[#E2DFEA] dark:bg-white/95 dark:ring-white/20">
            <img
              src="/astral-mark.svg"
              alt=""
              width={24}
              height={24}
              className="size-6 object-contain"
            />
          </span>
          <span className="text-sm font-bold tracking-[0.06em] text-[#1E1B4B] uppercase dark:text-white">
            Astral
          </span>
        </a>

        <div
          aria-hidden="true"
          className="mx-1 hidden h-5 w-px bg-[#E2DFEA] md:block dark:bg-[#353438]"
        />

        {/* Desktop links */}
        <ul className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = currentActive === item.id
            const hasBadge = item.id === "consensus" && showPendingBadge

            return (
              <li key={item.id}>
                <a
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => handleNavClick(item)}
                  className={cn(
                    "inline-flex h-8 items-center gap-2 rounded-full px-4 text-[13px] whitespace-nowrap transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-[#1E1B4B] font-semibold text-white shadow-xs dark:bg-[#C4C1FB] dark:text-[#181445]"
                      : "font-medium text-[#1E1B4B]/80 hover:bg-[#F3EFFA] hover:text-[#1E1B4B] dark:text-[#C8C5D0] dark:hover:bg-[#2A292D] dark:hover:text-white"
                  )}
                >
                  <span>{item.label}</span>
                  {hasBadge && (
                    <span
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                        isActive
                          ? "bg-[#EBE7F2] text-[#1E1B4B] dark:bg-[#181445]/15 dark:text-[#181445]"
                          : "bg-[#F3EFFA] text-[#1E1B4B] dark:bg-[#353438] dark:text-[#E5E1E6]"
                      )}
                    >
                      {consensusPendingCount}
                    </span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>

        <div
          aria-hidden="true"
          className="mx-1 hidden h-5 w-px bg-[#E2DFEA] md:block dark:bg-[#353438]"
        />

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={walletBusy || modules.length === 0}
            onClick={() => void handleWalletClick()}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55",
              address
                ? "border-[#E2DFEA]/80 bg-[#F3EFFA] text-[#47464F] hover:bg-[#EBE7F2] dark:border-[#353438] dark:bg-[#2A292D] dark:text-[#E5E1E6] dark:hover:bg-[#353438]"
                : "border-[#1E1B4B] bg-[#1E1B4B] text-white hover:bg-[#2D2A5B] dark:border-[#C4C1FB] dark:bg-[#C4C1FB] dark:text-[#181445] dark:hover:bg-[#D4D2FC]"
            )}
          >
            {address ? (
              <>
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-[#15803D] dark:bg-emerald-400"
                />
                <span className="font-mono text-xs tracking-wide tabular-nums">
                  {formatAddress(address)}
                </span>
              </>
            ) : (
              <>
                <Wallet className="size-3.5" />
                <span>{walletBusy ? "Connecting…" : "Connect"}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label="Toggle color theme"
            title="Toggle theme (D)"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-[#E2DFEA] bg-[#F3EFFA]/80 text-[#47464F] transition-colors outline-none hover:bg-[#EBE7F2] hover:text-[#1E1B4B] focus-visible:ring-2 focus-visible:ring-ring dark:border-[#353438] dark:bg-[#2A292D] dark:text-[#C8C5D0] dark:hover:bg-[#353438] dark:hover:text-white"
          >
            <Sun className="size-3.5 dark:hidden" />
            <Moon className="hidden size-3.5 dark:block" />
          </button>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="astral-mobile-nav"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full border border-[#E2DFEA] bg-[#F3EFFA]/80 text-[#1E1B4B] transition-colors outline-none hover:bg-[#EBE7F2] focus-visible:ring-2 focus-visible:ring-ring md:hidden dark:border-[#353438] dark:bg-[#2A292D] dark:text-[#E5E1E6] dark:hover:bg-[#353438]"
          >
            {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile glass panel */}
      {menuOpen && (
        <div
          id="astral-mobile-nav"
          className="pointer-events-auto mt-2 w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E2DFEA] bg-white/[0.9] p-2 text-[#1C1B1F] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_18px_40px_rgba(30,27,75,0.12)] backdrop-blur-xl backdrop-saturate-[180%] md:hidden dark:border-[#353438] dark:bg-[#1C1B1F]/[0.9] dark:text-[#E5E1E6] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_20px_44px_rgba(0,0,0,0.55)]"
        >
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = currentActive === item.id
              const hasBadge = item.id === "consensus" && showPendingBadge

              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleNavClick(item)}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "bg-[#1E1B4B] text-white dark:bg-[#C4C1FB] dark:text-[#181445]"
                        : "text-[#1C1B1F] hover:bg-[#F3EFFA] dark:text-[#E5E1E6] dark:hover:bg-[#2A292D]"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex size-8 items-center justify-center rounded-xl border",
                          isActive
                            ? "border-white/15 bg-white/12 text-white dark:border-[#181445]/15 dark:bg-[#181445]/10 dark:text-[#181445]"
                            : "border-[#E2DFEA] bg-[#F3EFFA] text-[#1E1B4B] dark:border-[#353438] dark:bg-[#2A292D] dark:text-[#C8C5D0]"
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="flex flex-col">
                        <span className="text-sm leading-tight font-semibold">
                          {item.label}
                        </span>
                        <span
                          className={cn(
                            "text-xs",
                            isActive
                              ? "text-white/75 dark:text-[#181445]/75"
                              : "text-[#47464F] dark:text-[#C8C5D0]"
                          )}
                        >
                          {item.description}
                        </span>
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {hasBadge && (
                        <span
                          className={cn(
                            "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                            isActive
                              ? "bg-[#EBE7F2] text-[#1E1B4B] dark:bg-[#181445]/15 dark:text-[#181445]"
                              : "bg-[#F3EFFA] text-[#1E1B4B] dark:bg-[#353438] dark:text-[#E5E1E6]"
                          )}
                        >
                          {consensusPendingCount}
                        </span>
                      )}
                      <ChevronRight
                        className={cn(
                          "size-4 shrink-0",
                          isActive
                            ? "text-white/75 dark:text-[#181445]/70"
                            : "text-[#787680]"
                        )}
                      />
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-[#E2DFEA] px-3 pt-2.5 pb-1 text-xs text-[#47464F] dark:border-[#353438] dark:text-[#C8C5D0]">
            <span>Autonomous Treasury Layer</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[#1E1B4B] dark:text-[#E5E1E6]">
              <span className="size-1.5 rounded-full bg-[#15803D] dark:bg-emerald-400" />
              Stellar {networkLabel}
            </span>
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
