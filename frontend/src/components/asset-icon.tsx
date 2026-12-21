import { cn } from "cn"

export function AssetIcon({
  code,
  className,
}: {
  code: string
  className?: string
}) {
  if (code === "USDC") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-info text-[10px] font-bold text-info-foreground",
          className
        )}
      >
        $
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground",
        className
      )}
    >
      X
    </span>
  )
}
