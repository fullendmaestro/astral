import {
  createContext,
  useContext,
  type HTMLAttributes,
  type ImgHTMLAttributes,
} from "react"

import { cn } from "cn"

const AvatarGroupContext = createContext(false)

export function Avatar({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  const grouped = useContext(AvatarGroupContext)
  return (
    <span
      data-slot="avatar"
      className={cn(
        "relative inline-flex size-6 shrink-0 overflow-hidden rounded-full border-2 border-card bg-muted",
        grouped && "-ml-2 first:ml-0",
        className
      )}
      {...props}
    />
  )
}

export function AvatarImage({
  className,
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      data-slot="avatar-image"
      className={cn("aspect-square size-full object-cover", className)}
      {...props}
    />
  )
}

export function AvatarFallback({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      data-slot="avatar-fallback"
      className={cn(
        "flex size-full items-center justify-center bg-muted text-xs font-medium",
        className
      )}
      {...props}
    />
  )
}

export function AvatarGroup({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <AvatarGroupContext.Provider value>
      <div
        data-slot="avatar-group"
        className={cn("flex items-center", className)}
        {...props}
      />
    </AvatarGroupContext.Provider>
  )
}

export function AvatarGroupCount({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      data-slot="avatar-group-count"
      className={cn(
        "-ml-2 inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-medium",
        className
      )}
      {...props}
    />
  )
}
