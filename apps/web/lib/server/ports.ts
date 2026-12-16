import { dirname } from "node:path"
import type { LlmPort, RetrievalPort } from "@alexander-llm/application"
import type { CompendiumConfig } from "@alexander-llm/config"
import {
  findConfigPath,
  getPromptPath,
  loadCompendiumConfig,
  loadPromptFile,
  resolveVaultPath,
} from "@alexander-llm/config"
import { Intake } from "@alexander-llm/intake"
import { type CompileContext, Processing } from "@alexander-llm/processing"
import { completeText } from "@alexander-llm/providers"
import { readSnippetsForHits, searchVault } from "@alexander-llm/retrieval"
import { ensureVaultReady, GitVault } from "@alexander-llm/vault"

export interface Ports {
  vault: GitVault
  intake: Intake
  processing: Processing
  retrieval: RetrievalPort
  llm: LlmPort
  config: CompendiumConfig
  repoRoot: string
  vaultPath: string
}

let portsPromise: Promise<Ports> | null = null

export async function getPorts(): Promise<Ports> {
  if (!portsPromise) {
    portsPromise = (async () => {
      const resolvedPath = await ensureVaultReady(resolveVaultPath())
      const cfgFile = findConfigPath(dirname(resolvedPath)) ?? findConfigPath(process.cwd())
      const repoRoot = cfgFile ? dirname(cfgFile) : process.cwd()
      const config = loadCompendiumConfig(repoRoot)
      const vault = new GitVault(resolvedPath)
      const intake = new Intake(vault)
      const compileCtx: CompileContext = { config, repoRoot }
      const processing = new Processing(vault, compileCtx)

      const retrieval: RetrievalPort = {
        search: (vaultPath, query, limit) => searchVault(vaultPath, query, limit),
        readSnippets: (vaultPath, hits, maxChars) => readSnippetsForHits(vaultPath, hits, maxChars),
      }

      const llm: LlmPort = {
        completeText: (params) =>
          completeText({
            role: params.role,
            system: loadPromptFile(getPromptPath(params.role, config, repoRoot), params.system),
            user: params.user,
            config,
          }),
      }

      return {
        vault,
        intake,
        processing,
        retrieval,
        llm,
        config,
        repoRoot,
        vaultPath: resolvedPath,
      }
    })()

    portsPromise.catch(() => {
      portsPromise = null
    })
  }
  return portsPromise
}
