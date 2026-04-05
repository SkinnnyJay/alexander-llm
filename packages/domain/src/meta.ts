import { z } from "zod"

export const EntityMetaSchema = z.object({
  id: z.string(),
  kind: z.string(),
  version: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  commitHash: z.string().optional(),
  sourceIds: z.array(z.string()),
})

export type EntityMeta = z.infer<typeof EntityMetaSchema>
