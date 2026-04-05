import { z } from "zod"
import { EntityMetaSchema } from "./meta"

export const SourceSchema = EntityMetaSchema.extend({
  kind: z.literal("source"),
  uri: z.string(),
  contentHash: z.string(),
  rawPath: z.string(),
  status: z.enum(["raw", "normalized", "compiled", "error"]),
  tags: z.array(z.string()),
})

export type Source = z.infer<typeof SourceSchema>
