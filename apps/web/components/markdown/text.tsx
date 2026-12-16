import type { Components } from "react-markdown"
import { cn } from "@/lib/utils"

export const textComponents: Components = {
  p: ({ className, children, ...props }) => (
    <p className={cn("leading-7 text-zinc-300 [&:not(:first-child)]:mt-4", className)} {...props}>
      {children}
    </p>
  ),
  a: ({ className, children, href, ...props }) => (
    <a
      className={cn(
        "font-medium text-amber-400 underline underline-offset-4 hover:text-amber-300",
        className,
      )}
      href={href}
      rel="noopener noreferrer"
      target={href?.startsWith("http") ? "_blank" : undefined}
      {...props}
    >
      {children}
    </a>
  ),
  ul: ({ className, children, ...props }) => (
    <ul
      className={cn("my-4 ml-6 list-disc text-zinc-300 marker:text-zinc-500", className)}
      {...props}
    >
      {children}
    </ul>
  ),
  ol: ({ className, children, ...props }) => (
    <ol
      className={cn("my-4 ml-6 list-decimal text-zinc-300 marker:text-zinc-500", className)}
      {...props}
    >
      {children}
    </ol>
  ),
  li: ({ className, children, ...props }) => (
    <li className={cn("mt-1.5", className)} {...props}>
      {children}
    </li>
  ),
  blockquote: ({ className, children, ...props }) => (
    <blockquote
      className={cn("mt-4 border-l-4 border-amber-600/50 pl-4 italic text-zinc-400", className)}
      {...props}
    >
      {children}
    </blockquote>
  ),
  hr: ({ className, ...props }) => (
    <hr className={cn("my-8 border-zinc-800", className)} {...props} />
  ),
  strong: ({ className, ...props }) => (
    <strong className={cn("font-semibold text-zinc-100", className)} {...props} />
  ),
}
