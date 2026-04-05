import { z } from "zod"
import { EntityMetaSchema } from "./meta"

export const ClaimSchema = EntityMetaSchema.extend({
  kind: z.literal("claim"),
  pageId: z.string(),
  statement: z.string(),
  confidence: z.enum(["high", "medium", "low", "hypothesis"]),
  evidence: z.array(z.string()),
})

export type Claim = z.infer<typeof ClaimSchema>
