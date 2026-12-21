import * as React from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

export interface NativeSelectProps
  extends React.ComponentPropsWithoutRef<"select"> {
  leadingIcon?: React.ReactNode
}

const NativeSelect = React.forwardRef<HTMLSelectElement, NativeSelectProps>(
  ({ className, leadingIcon, children, ...props }, ref) => {
    return (
      <div className="relative w-full">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center"
          >
            {leadingIcon}
          </span>
        )}
        <select
          ref={ref}
          data-slot="select"
          className={cn(
            "flex h-10 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card py-2 pr-9 text-sm font-medium text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/20",
            leadingIcon ? "pl-10" : "pl-3",
            className
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    )
  }
)
NativeSelect.displayName = "NativeSelect"

export { NativeSelect }
