import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { type ResearchConfig, ResearchConfigSchema } from "@alexander-llm/contracts"
import { type AppError, createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { parse as parseYaml } from "yaml"

type Loaded = { config: ResearchConfig } | { error: AppError }

export function loadResearchConfig(path: string): Loaded {
  let raw: unknown
  try {
    raw = parseYaml(readFileSync(resolve(path), "utf-8"))
  } catch (e) {
    const message = `Invalid research.yaml: ${String(e)}`
    return { error: createError(ErrorCodes.INVALID_INPUT, ErrorKinds.domain, message, {}, e) }
  }

  const parsed = ResearchConfigSchema.safeParse(raw)
  if (parsed.success) return { config: parsed.data }
  return { error: createError(ErrorCodes.INVALID_INPUT, ErrorKinds.domain, parsed.error.message) }
}
