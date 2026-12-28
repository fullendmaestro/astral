type SuccessIconProps = {
  className?: string
}

export function SuccessIcon({ className = "size-12" }: SuccessIconProps) {
  return (
    <img
      src="/success-icon.svg"
      alt=""
      aria-hidden="true"
      className={className}
    />
  )
}
