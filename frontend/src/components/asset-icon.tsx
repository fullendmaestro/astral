import { cn } from "cn"
import usdcAvatar from "@/assets/tokens/usdc.svg"
import xlmAvatar from "@/assets/tokens/stellar.svg"
import eurcAvatar from "@/assets/tokens/eurc.svg"

export function AssetIcon({
  code,
  className,
}: {
  code: string
  className?: string
}) {
  const avatar = code === "USDC" ? usdcAvatar : code === "EURC" ? eurcAvatar : xlmAvatar
  return (
    <img src={avatar} alt="" aria-hidden="true" className={cn("size-5 shrink-0 rounded-full", className)} />
  )
}
