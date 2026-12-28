import type { ReactNode } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft } from "lucide-react"

import { cn } from "cn"

export interface VaultTransferShellProps {
  title: string
  subtitle: string
  backTo?: string
  backLabel?: string
  showHeader?: boolean
  children: ReactNode
  className?: string
}

export function VaultTransferShell({
  title,
  subtitle,
  backTo = "/vault",
  backLabel = "Back to Vault",
  showHeader = true,
  children,
  className,
}: VaultTransferShellProps) {
  return (
    <section
      className={cn(
        "mx-auto flex w-full max-w-[500px] flex-col py-4 sm:py-8",
        className
      )}
    >
      <div className="rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xs sm:p-6">
        {showHeader && <div className="mb-5 flex items-start gap-3">
          <Link
            to={backTo}
            aria-label={backLabel}
            className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-2xl leading-tight font-semibold tracking-[-0.02em] text-foreground">
              {title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>}
        {children}
      </div>
    </section>
  )
}

export function SummaryRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: ReactNode
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "text-right font-medium text-foreground tabular-nums",
          mono && "font-mono text-[13px]"
        )}
      >
        {value}
      </span>
    </div>
  )
}
