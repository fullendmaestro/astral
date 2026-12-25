import { useEffect, useState } from "react"
import { Link, useLocation } from "react-router-dom"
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
import { Button } from "@/components/ui/button"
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
    href: "/vault",
    description: "Shared treasuries & members",
    icon: Vault,
  },
  {
    id: "consensus",
    label: "Consensus",
    href: "/consensus",
    description: "Quorum & approval workflows",
    icon: Scale,
  },
  {
    id: "analytics",
    label: "Analytics",
    href: "/analytics",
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

  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [walletBusy, setWalletBusy] = useState(false)

  const matchedNavItem = NAV_ITEMS.find((item) => {
    if (item.id === "vault") {
      return (
        pathname === "/vault" ||
        pathname.startsWith("/vault/") ||
        pathname.startsWith("/vaults/")
      )
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`)
  })
  const currentActive = activeId ?? matchedNavItem?.id ?? "vault"
  const networkLabel = getNetworkLabel(network)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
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
      className={cn("sticky top-0 z-50 w-full px-4 pt-4 sm:px-6", className)}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center">
        <nav
          aria-label="Primary navigation"
          className={cn(
            "flex w-full max-w-4xl items-center justify-between gap-2 rounded-full border border-border bg-card py-1.5 pr-1.5 pl-2.5 text-card-foreground transition-shadow duration-150 ease-out motion-reduce:transition-none md:w-auto md:justify-center md:gap-2",
            scrolled ? "shadow-sm" : "shadow-xs"
          )}
        >
          {/* Brand */}
          <Link
            to="/vault"
            onClick={() => setMenuOpen(false)}
            className="flex shrink-0 items-center gap-2 rounded-full px-1 py-0.5 pr-2 transition-opacity duration-120 ease-out outline-none hover:opacity-85 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
          >
            <span className="flex size-7 items-center justify-center rounded-full border border-border bg-white">
              <img
                src="/astral-mark.svg"
                alt=""
                width={20}
                height={20}
                className="size-5 object-contain"
              />
            </span>
            <span className="text-sm font-bold tracking-[0.06em] text-primary uppercase dark:text-foreground">
              Astral
            </span>
          </Link>

          <div
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px bg-border md:block"
          />

          {/* Desktop navigation */}
          <ul className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const isActive = currentActive === item.id
              const hasBadge = item.id === "consensus" && showPendingBadge

              return (
                <li key={item.id}>
                  <Link
                    to={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleNavClick(item)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] whitespace-nowrap transition-colors duration-120 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                      isActive
                        ? "bg-primary font-semibold text-primary-foreground"
                        : "font-medium text-foreground/80 hover:bg-muted hover:text-foreground dark:hover:bg-[var(--surface-container-high)]"
                    )}
                  >
                    <span>{item.label}</span>
                    {hasBadge && (
                      <span
                        className={cn(
                          "inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-semibold tabular-nums",
                          isActive
                            ? "bg-primary-foreground text-primary"
                            : "bg-surface-container text-foreground"
                        )}
                      >
                        {consensusPendingCount}
                      </span>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>

          <div
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px bg-border md:block"
          />

          {/* Right actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant={address ? "secondary" : "default"}
              disabled={walletBusy || modules.length === 0}
              onClick={() => void handleWalletClick()}
              title={address}
              aria-label={
                address
                  ? `Connected wallet ${address} on Stellar ${networkLabel}`
                  : "Connect Stellar wallet"
              }
              className={cn(
                "h-8 rounded-full px-3.5 text-[13px]",
                address &&
                  "border border-border bg-surface-container-low text-foreground hover:bg-surface-container dark:bg-[var(--surface-container-high)] dark:hover:bg-[var(--surface-container-highest)]"
              )}
            >
              {address ? (
                <>
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full bg-success"
                  />
                  <span className="font-mono text-xs font-medium tracking-wide text-muted-foreground tabular-nums">
                    {formatAddress(address)}
                  </span>
                </>
              ) : (
                <>
                  <Wallet className="size-3.5" />
                  <span>{walletBusy ? "Connecting…" : "Connect"}</span>
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleTheme}
              aria-label="Toggle color theme"
              title="Toggle theme (D)"
              className="rounded-full border border-border bg-surface-container-low text-muted-foreground hover:bg-surface-container hover:text-foreground dark:bg-[var(--surface-container-high)] dark:hover:bg-[var(--surface-container-highest)]"
            >
              <Sun className="size-3.5 dark:hidden" />
              <Moon className="hidden size-3.5 dark:block" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-expanded={menuOpen}
              aria-controls="astral-mobile-nav"
              aria-label={
                menuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-full border border-border bg-muted text-foreground hover:bg-[var(--surface-container)] md:hidden dark:bg-[var(--surface-container-high)] dark:hover:bg-[var(--surface-container-highest)]"
            >
              {menuOpen ? (
                <X className="size-4" />
              ) : (
                <Menu className="size-4" />
              )}
            </Button>
          </div>
        </nav>

        {/* Mobile navigation panel */}
        {menuOpen && (
          <div
            id="astral-mobile-nav"
            className="mt-2 w-full max-w-4xl overflow-hidden rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-sm md:hidden"
          >
            <ul className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const isActive = currentActive === item.id
                const hasBadge = item.id === "consensus" && showPendingBadge

                return (
                  <li key={item.id}>
                    <Link
                      to={item.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => handleNavClick(item)}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 transition-colors duration-120 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-muted dark:hover:bg-[var(--surface-container-high)]"
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={cn(
                            "flex size-8 items-center justify-center rounded-md border",
                            isActive
                              ? "border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground"
                              : "border-border bg-muted text-primary dark:bg-[var(--surface-container-high)] dark:text-foreground"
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
                                ? "text-primary-foreground/75"
                                : "text-muted-foreground"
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
                                ? "bg-primary-foreground/90 text-primary dark:bg-primary-foreground/15 dark:text-primary-foreground"
                                : "bg-muted text-foreground dark:bg-[var(--surface-container-high)]"
                            )}
                          >
                            {consensusPendingCount}
                          </span>
                        )}
                        <ChevronRight
                          className={cn(
                            "size-4 shrink-0",
                            isActive
                              ? "text-primary-foreground/75"
                              : "text-muted-foreground"
                          )}
                        />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            <div className="mt-2 flex items-center justify-between border-t border-border px-3 pt-2.5 pb-1 text-xs text-muted-foreground">
              <span>Autonomous Treasury Layer</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-success"
                />
                Stellar {networkLabel}
              </span>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

export default Navbar
