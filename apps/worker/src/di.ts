import { dirname } from "path"
import { GitVault, ensureVaultReady } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing, type CompileContext } from "@alexander-llm/processing"
import { loadCompendiumConfig, findConfigPath, resolveVaultPath } from "@alexander-llm/config"

export async function buildPorts() {
  const resolvedPath = await ensureVaultReady(resolveVaultPath())
  const cfgFile = findConfigPath(dirname(resolvedPath)) ?? findConfigPath(process.cwd())
  const repoRoot = cfgFile ? dirname(cfgFile) : process.cwd()
  const config = loadCompendiumConfig(repoRoot)

  const vault = new GitVault(resolvedPath)
  const intake = new Intake(vault)
  const compileCtx: CompileContext = { config, repoRoot }
  const processing = new Processing(vault, compileCtx)

  return { vault, intake, processing, config, repoRoot, vaultPath: resolvedPath }
}
