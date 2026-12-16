import type { Components } from "react-markdown"
import { cn } from "@/lib/utils"

export const tableComponents: Components = {
  table: ({ className, children, ...props }) => (
    <div className="my-4 w-full overflow-x-auto rounded-lg border border-zinc-800">
      <table className={cn("w-full caption-bottom text-sm text-zinc-300", className)} {...props}>
        {children}
      </table>
    </div>
  ),
  thead: ({ className, ...props }) => (
    <thead className={cn("[&_tr]:border-b border-zinc-800", className)} {...props} />
  ),
  tbody: ({ className, ...props }) => (
    <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />
  ),
  tr: ({ className, ...props }) => (
    <tr
      className={cn(
        "border-b border-zinc-800/80 transition-colors hover:bg-zinc-900/40",
        className,
      )}
      {...props}
    />
  ),
  th: ({ className, ...props }) => (
    <th
      className={cn(
        "h-10 px-3 text-left align-middle font-medium text-zinc-200 [&:has([role=checkbox])]:pr-0",
        className,
      )}
      {...props}
    />
  ),
  td: ({ className, ...props }) => (
    <td
      className={cn("p-3 align-middle text-zinc-300 [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  ),
}
