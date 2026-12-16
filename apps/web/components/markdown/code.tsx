import type { Components } from "react-markdown"
import { cn } from "@/lib/utils"

export const codeComponents: Components = {
  code: ({ className, children, ...props }) => {
    const isFenced = Boolean(className && String(className).includes("language-"))
    if (isFenced) {
      return (
        <code
          className={cn("block w-full font-mono text-xs leading-relaxed text-zinc-200", className)}
          {...props}
        >
          {children}
        </code>
      )
    }
    return (
      <code
        className={cn(
          "rounded bg-zinc-800/80 px-[0.3rem] py-[0.15rem] font-mono text-[0.85em] text-amber-200/90",
          className,
        )}
        {...props}
      >
        {children}
      </code>
    )
  },
  pre: ({ className, children, ...props }) => (
    <pre
      className={cn(
        "my-4 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4",
        className,
      )}
      {...props}
    >
      {children}
    </pre>
  ),
}
