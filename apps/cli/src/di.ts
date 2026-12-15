import { dirname } from "path"
import { execFile } from "child_process"
import { promisify } from "util"
import { GitVault, ensureVaultReady } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing, type CompileContext } from "@alexander-llm/processing"
import { searchVault, readSnippetsForHits } from "@alexander-llm/retrieval"
import { completeText } from "@alexander-llm/providers"
import { loadCompendiumConfig, findConfigPath, getPromptPath, loadPromptFile, resolveVaultPath } from "@alexander-llm/config"
import type { CompendiumConfig } from "@alexander-llm/config"
import type { RetrievalPort, LlmPort, RunnerPort } from "@alexander-llm/application"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "@alexander-llm/application"

const execFileAsync = promisify(execFile)

export interface Ports {
  vault: GitVault
  intake: Intake
  processing: Processing
  retrieval: RetrievalPort
  llm: LlmPort
  runner: RunnerPort
  config: CompendiumConfig
  repoRoot: string
  vaultPath: string
}

function buildRetrievalAdapter(): RetrievalPort {
  return {
    search: (vaultPath, query, limit) => searchVault(vaultPath, query, limit),
    readSnippets: (vaultPath, hits, maxChars) => readSnippetsForHits(vaultPath, hits, maxChars),
  }
}

function buildLlmAdapter(config: CompendiumConfig, repoRoot: string): LlmPort {
  return {
    completeText: (params) =>
      completeText({ role: params.role as never, system: loadPromptFile(getPromptPath(params.role as never, config, repoRoot), params.system), user: params.user, config }),
  }
}

function buildRunnerAdapter(): RunnerPort {
  return {
    exec: async (cmd, timeoutMs = RUNNER_DEFAULT_TIMEOUT_MS) => {
      const res = await execFileAsync(cmd[0]!, cmd.slice(1), {
        maxBuffer: 32 * 1024 * 1024,
        timeout: timeoutMs,
        env: { ...process.env, CI: process.env["CI"] ?? "" },
      })
      return { stdout: res.stdout?.toString() ?? "", stderr: res.stderr?.toString() ?? "" }
    },
  }
}

export async function buildPorts(): Promise<Ports> {
  const resolvedPath = await ensureVaultReady(resolveVaultPath())
  const cfgFile = findConfigPath(dirname(resolvedPath)) ?? findConfigPath(process.cwd())
  const repoRoot = cfgFile ? dirname(cfgFile) : process.cwd()
  const config = loadCompendiumConfig(repoRoot)

  const vault = new GitVault(resolvedPath)
  const intake = new Intake(vault)
  const compileCtx: CompileContext = { config, repoRoot }
  const processing = new Processing(vault, compileCtx)
  const retrieval = buildRetrievalAdapter()
  const llm = buildLlmAdapter(config, repoRoot)
  const runner = buildRunnerAdapter()

  return { vault, intake, processing, retrieval, llm, runner, config, repoRoot, vaultPath: resolvedPath }
}
