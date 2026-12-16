import type { Components } from "react-markdown"
import { cn } from "@/lib/utils"

export const imageComponents: Components = {
  img: ({ className, alt, ...props }) => (
    <img
      className={cn(
        "my-4 max-h-[min(70vh,560px)] w-auto max-w-full rounded-md border border-zinc-800",
        className,
      )}
      alt={alt ?? ""}
      {...props}
    />
  ),
}
