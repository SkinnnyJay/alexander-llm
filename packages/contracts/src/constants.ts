import { z } from "zod"

/** The vault branch that holds accepted content. */
export const DEFAULT_BRANCH = "main"

export const VaultPageKindSchema = z.enum(["entity", "concept", "synthesis", "notebook", "run"])

export const PrioritySchema = z.enum(["high", "normal", "low"])
