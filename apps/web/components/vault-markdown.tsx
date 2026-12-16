"use client"

import type { Components } from "react-markdown"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"
import { codeComponents } from "./markdown/code"
import { headingComponents } from "./markdown/headings"
import { imageComponents } from "./markdown/image"
import { tableComponents } from "./markdown/table"
import { textComponents } from "./markdown/text"

const mdComponents: Components = {
  ...headingComponents,
  ...textComponents,
  ...codeComponents,
  ...tableComponents,
  ...imageComponents,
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
