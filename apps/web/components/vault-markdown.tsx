"use client"

import type { Components } from "react-markdown"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

const mdComponents: Components = {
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
  img: ({ className, alt, ...props }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={cn(
        "my-4 max-h-[min(70vh,560px)] w-auto max-w-full rounded-md border border-zinc-800",
        className,
      )}
      alt={alt ?? ""}
      {...props}
    />
  ),
  strong: ({ className, ...props }) => (
    <strong className={cn("font-semibold text-zinc-100", className)} {...props} />
  ),
}

export function VaultMarkdown({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("vault-markdown max-w-none", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
        {content}
      </ReactMarkdown>
    </div>
  )
}
