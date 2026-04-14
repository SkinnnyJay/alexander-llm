import { createError } from "@alexander-llm/errors"
import type { Actor } from "@alexander-llm/contracts"

const ACTORS: Actor[] = ["cli", "mcp", "web", "worker", "agent"]

export function assertActor(actor: string): asserts actor is Actor {
  if (!ACTORS.includes(actor as Actor)) {
    throw createError("POLICY_DENIED", "domain", `Unknown actor: ${actor}`)
  }
}
