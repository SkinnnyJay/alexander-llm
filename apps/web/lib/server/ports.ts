import { dirname } from "path"
import { GitVault, ensureVaultReady } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing, type CompileContext } from "@alexander-llm/processing"
import { searchVault, readSnippetsForHits } from "@alexander-llm/retrieval"
import { completeText } from "@alexander-llm/providers"
import { loadCompendiumConfig, findConfigPath, getPromptPath, loadPromptFile, resolveVaultPath } from "@alexander-llm/config"
import type { CompendiumConfig } from "@alexander-llm/config"
import type { RetrievalPort, LlmPort } from "@alexander-llm/application"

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
          completeText({ role: params.role as never, system: loadPromptFile(getPromptPath(params.role as never, config, repoRoot), params.system), user: params.user, config }),
      }

      return { vault, intake, processing, retrieval, llm, config, repoRoot, vaultPath: resolvedPath }
    })()

    portsPromise.catch(() => {
      portsPromise = null
    })
  }
  return portsPromise
}

export function resetPortsCache(): void {
  portsPromise = null
}
