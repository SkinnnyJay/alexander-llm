import * as React from "react"
import { cn } from "@/lib/utils"

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: "default" | "secondary" | "outline" | "ghost"
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", disabled, ...props }, ref) => (
    <button
      ref={ref}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
        "disabled:pointer-events-none disabled:opacity-50",
        variant === "default" && "bg-amber-600 text-white hover:bg-amber-500 px-4 py-2",
        variant === "secondary" && "bg-zinc-800 text-zinc-100 hover:bg-zinc-700 px-4 py-2",
        variant === "outline" &&
          "border border-zinc-700 bg-transparent hover:bg-zinc-800/80 px-4 py-2",
        variant === "ghost" && "hover:bg-zinc-800/60 px-3 py-1.5",
        className,
      )}
      {...props}
    />
  ),
)
Button.displayName = "Button"
