import { listWatchlists, runWatchlist, upsertWatchlist } from "@alexander-llm/application"
import chalk from "chalk"
import type { Command } from "commander"
import { buildPorts } from "../di"
import { cliRequest, fail, unwrap } from "../output"

async function list(): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(await listWatchlists(cliRequest({}), { vault: p.vault }))
  if (r.data.watchlists.length === 0) {
    console.log(
      chalk.dim(
        "No watchlists. Create one with: compendium watchlist add --name <name> --queries <q1,q2>",
      ),
    )
    return
  }
  for (const wl of r.data.watchlists) {
    console.log(chalk.cyan(wl.name) + chalk.dim(` (${wl.id})`))
    for (const q of wl.queries) console.log(chalk.dim(`  • ${q}`))
  }
}

async function add(opts: { name: string; queries: string; id?: string }): Promise<void> {
  const queries = opts.queries
    .split(",")
    .map((q) => q.trim())
    .filter(Boolean)
  if (queries.length === 0) fail("At least one query is required.")
  const p = await buildPorts()
  const r = unwrap(
    await upsertWatchlist(cliRequest({ name: opts.name, queries, id: opts.id }), {
      vault: p.vault,
    }),
  )
  console.log(chalk.green(`✓ Watchlist "${r.data.watchlist.name}" (${r.data.watchlist.id})`))
  console.log(chalk.dim(`  queries: ${r.data.watchlist.queries.join(", ")}`))
}

async function run(id: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await runWatchlist(cliRequest({ id }), {
      vault: p.vault,
      vaultPath: p.vaultPath,
      retrieval: p.retrieval,
    }),
  )
  console.log(chalk.bold(r.data.summary))
  for (const qr of r.data.results) {
    console.log(chalk.cyan(`\n  "${qr.query}"`) + chalk.dim(` — ${qr.hitCount} hit(s)`))
    for (const h of qr.topHits) {
      console.log(chalk.dim(`    • ${h.title} (${h.vaultPath})`))
    }
  }
}

export function registerWatchlistCommands(program: Command): void {
  const watchlist = program.command("watchlist").description("Manage vault watchlists")

  watchlist.command("list").description("List all watchlists").action(list)

  watchlist
    .command("add")
    .description("Create or update a watchlist")
    .requiredOption("-n, --name <name>", "Watchlist name")
    .requiredOption("--queries <queries>", "Comma-separated search queries")
    .option("--id <id>", "Watchlist id (for updates)")
    .action(add)

  watchlist
    .command("run <id>")
    .description("Run a watchlist: search each query and summarize hits")
    .action(run)
}
