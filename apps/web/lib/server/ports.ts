import { dirname } from "path"
import { GitVault, ensureVaultReady } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing, type CompileContext } from "@alexander-llm/processing"
import { loadCompendiumConfig, findConfigPath, resolveVaultPath } from "@alexander-llm/config"
import type { CompendiumConfig } from "@alexander-llm/config"

export interface Ports {
  vault: GitVault
  intake: Intake
  processing: Processing
  config: CompendiumConfig
  repoRoot: string
  vaultPath: string
}

let portsPromise: Promise<Ports> | null = null

export async function getPorts(): Promise<Ports> {
  portsPromise ??= (async () => {
    const resolvedPath = await ensureVaultReady(resolveVaultPath())
    const cfgFile = findConfigPath(dirname(resolvedPath)) ?? findConfigPath(process.cwd())
    const repoRoot = cfgFile ? dirname(cfgFile) : process.cwd()
    const config = loadCompendiumConfig(repoRoot)
    const vault = new GitVault(resolvedPath)
    const intake = new Intake(vault)
    const compileCtx: CompileContext = { config, repoRoot }
    const processing = new Processing(vault, compileCtx)
    return { vault, intake, processing, config, repoRoot, vaultPath: resolvedPath }
  })()
  return portsPromise
}

export function resetPortsCache(): void {
  portsPromise = null
}

export function portsError(message: string): Error {
  return new Error(message)
}
