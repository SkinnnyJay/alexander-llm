import * as React from "react"
import { cn } from "@/lib/utils"

const VARIANT_CLASSES = {
  default: "bg-amber-600 text-zinc-950 hover:bg-amber-500 px-4 py-2",
  secondary: "bg-zinc-800 text-zinc-100 hover:bg-zinc-700 px-4 py-2",
  outline: "border border-zinc-700 bg-transparent hover:bg-zinc-800/80 px-4 py-2",
  ghost: "hover:bg-zinc-800/60 px-3 py-1.5",
}

export type ButtonVariant = keyof typeof VARIANT_CLASSES

export const DEFAULT_VARIANT: ButtonVariant = "default"

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: ButtonVariant
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = DEFAULT_VARIANT, disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
        "disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  ),
)
Button.displayName = "Button"
