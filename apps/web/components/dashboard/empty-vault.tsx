import { PATH_TEXT } from "@/lib/styles"

const FIRST_COMMANDS = [
  "pnpm compendium onboard",
  "pnpm compendium ingest file ./README.md",
  "pnpm compendium compile <sourceId>",
  "pnpm compendium search knowledge",
]

export function EmptyVault() {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
      <h2 className="text-base font-semibold text-zinc-200 mb-2">Your vault is empty</h2>
      <p className="text-sm text-zinc-400 mb-5">
        Pipeline: ingest → compile → search. Without API keys, compile is a raw passthrough into{" "}
        <code className={PATH_TEXT}>wiki/</code>.
      </p>
      <div className="flex flex-col gap-2 items-center text-sm font-mono">
        {FIRST_COMMANDS.map((command) => (
          <code key={command} className="rounded bg-zinc-800 px-3 py-1.5 text-amber-200/90">
            {command}
          </code>
        ))}
      </div>
    </section>
  )
}
