import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseEnv, resolveLlmProvider } from "@alexander-llm/config"
import { createLogger } from "@alexander-llm/logging"
import chalk from "chalk"
import { Command } from "commander"
import { registerCompileCommands } from "./commands/register-compile"
import { registerHealCommand } from "./commands/register-heal"
import { registerBatchCommands } from "./commands/register-ingest-batch"
import { registerSourceCommands } from "./commands/register-ingest-source"
import { registerDebateCommand, registerQueryCommands } from "./commands/register-query"
import { registerResearchCommands } from "./commands/register-research"
import { registerSetupCommands } from "./commands/register-setup"
import { registerVaultCommands } from "./commands/register-vault"
import { registerWatchlistCommands } from "./commands/register-watchlist"
import { UTF8 } from "./constants"
import { loadEnvironment } from "./env"

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..")

loadEnvironment()

const logger = createLogger("cli")

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), UTF8)) as {
  version: string
}

const program = new Command()
  .name("compendium")
  .description("Compendium / LabWiki CLI")
  .version(version)

program.hook("preAction", async () => {
  try {
    const env = parseEnv()
    const p = resolveLlmProvider(env)
    if (p) logger.info({ llmProvider: p }, "LLM provider active")
    else {
      const msg =
        "No LLM API keys — offline mode: compile is a raw passthrough; answer returns vault excerpts."
      logger.warn(msg)
      console.warn(chalk.yellow(msg))
    }
  } catch (e) {
    logger.warn({ err: String(e) }, "LLM provider resolution warning")
  }
})

const ingest = program.command("ingest").description("Normalize sources into raw markdown")
registerSourceCommands(ingest)
registerBatchCommands(ingest)
registerCompileCommands(program)
registerQueryCommands(program)
registerResearchCommands(program)
registerVaultCommands(program)
registerSetupCommands(program, REPO_ROOT)
registerDebateCommand(program)
registerWatchlistCommands(program)
registerHealCommand(program)

program.parse()
