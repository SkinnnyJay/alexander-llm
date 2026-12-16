import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { parse as parseYaml } from "yaml"
import { type CompendiumConfig, CompendiumConfigSchema } from "./schema"

const DEFAULT_NAMES = ["compendium.config.yaml", "compendium.config.yml"]
const MAX_PARENT_DIRS = 20

export function findConfigPath(startDir: string = process.cwd()): string | undefined {
  const explicit = process.env.COMPENDIUM_CONFIG_PATH
  if (explicit) return resolve(explicit)
  let dir = resolve(startDir)
  for (let i = 0; i < MAX_PARENT_DIRS; i++) {
    for (const name of DEFAULT_NAMES) {
      const p = resolve(dir, name)
      if (existsSync(p)) return p
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return undefined
}

export function loadCompendiumConfig(repoRoot: string = process.cwd()): CompendiumConfig {
  const path = findConfigPath(repoRoot)
  if (!path) return {}
  const raw = readFileSync(path, "utf-8")
  const data = parseYaml(raw) as unknown
  const parsed = CompendiumConfigSchema.safeParse(data)
  if (!parsed.success) {
    throw new Error(`Invalid compendium config at ${path}: ${parsed.error.message}`)
  }
  return parsed.data
}
