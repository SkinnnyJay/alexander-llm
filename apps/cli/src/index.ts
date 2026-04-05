import { Command } from "commander"
import { runIngest } from "./commands/ingest"
import { runCompile } from "./commands/compile"
import { PageKindSchema } from "@alexander-llm/domain"

const program = new Command().name("cli").description("Compendium CLI").version("0.0.1")

program
  .command("ingest <url>")
  .description("Ingest a URL into the vault")
  .action(async (url: string) => {
    const result = await runIngest(url)
    if (result.ok) {
      console.log(`✓ Ingested: ${result.data.sourceId}`)
      if (result.data.isDuplicate) console.log("  (duplicate — skipped write)")
      else console.log(`  Commit: ${result.data.commitHash}`)
      console.log(`  Next: cli compile ${result.data.sourceId}`)
    } else {
      console.error(`✗ Error: ${result.error.message}`)
      process.exit(1)
    }
  })

program
  .command("compile <sourceId> [pageKind]")
  .description("Compile a raw source into a wiki page")
  .action(async (sourceId: string, pageKindArg = "concept") => {
    const parsed = PageKindSchema.safeParse(pageKindArg)
    const pageKind = parsed.success ? parsed.data : "concept"
    const result = await runCompile(sourceId, pageKind)
    if (result.ok) {
      console.log(`✓ Compiled: ${result.data.pageId}`)
      console.log(`  Path: ${result.data.vaultPath}`)
      console.log(`  Commit: ${result.data.commitHash}`)
    } else {
      console.error(`✗ Error: ${result.error.message}`)
      process.exit(1)
    }
  })

program.parse()
