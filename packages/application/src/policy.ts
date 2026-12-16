import { type Actor, ActorSchema } from "@alexander-llm/contracts"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"

export function assertActor(actor: string): asserts actor is Actor {
  if (!ActorSchema.options.includes(actor as Actor)) {
    throw createError(ErrorCodes.POLICY_DENIED, ErrorKinds.domain, `Unknown actor: ${actor}`)
  }
}
