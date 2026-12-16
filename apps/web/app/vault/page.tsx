"use client"

import { SiteNav } from "@/components/site-nav"
import { FileSidebar } from "@/components/vault/file-sidebar"
import { FileViewer } from "@/components/vault/file-viewer"
import { useVaultFile } from "@/components/vault/use-vault-file"
import { useVaultTree } from "@/components/vault/use-vault-tree"
import { DIM_TEXT } from "@/lib/styles"

export default function VaultPage() {
  useVaultTree()
  useVaultFile()

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Vault browser</h1>
            <p className="mt-0.5 text-sm text-zinc-400">
              <span className={DIM_TEXT}>raw/</span> = ingested sources ·{" "}
              <span className={DIM_TEXT}>wiki/</span> = wiki pages (LLM or passthrough) ·{" "}
              <span className={DIM_TEXT}>system/</span> = index &amp; journal.
            </p>
          </div>
          <SiteNav current="vault" />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[minmax(0,280px)_1fr]">
        <FileSidebar />
        <FileViewer />
      </main>
    </div>
  )
}
