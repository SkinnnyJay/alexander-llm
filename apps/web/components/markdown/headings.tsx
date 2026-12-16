import type { Components } from "react-markdown"
import { cn } from "@/lib/utils"

export const headingComponents: Components = {
  h1: ({ className, children, ...props }) => (
    <h1
      className={cn(
        "mt-8 first:mt-0 scroll-m-20 text-2xl font-semibold tracking-tight text-zinc-50",
        className,
      )}
      {...props}
    >
      {children}
    </h1>
  ),
  h2: ({ className, children, ...props }) => (
    <h2
      className={cn(
        "mt-8 scroll-m-20 border-b border-zinc-800 pb-2 text-xl font-semibold tracking-tight text-zinc-100",
        className,
      )}
      {...props}
    >
      {children}
    </h2>
  ),
  h3: ({ className, children, ...props }) => (
    <h3
      className={cn(
        "mt-6 scroll-m-20 text-lg font-semibold tracking-tight text-zinc-100",
        className,
      )}
      {...props}
    >
      {children}
    </h3>
  ),
  h4: ({ className, children, ...props }) => (
    <h4
      className={cn("mt-6 scroll-m-20 text-base font-semibold text-zinc-200", className)}
      {...props}
    >
      {children}
    </h4>
  ),
}
