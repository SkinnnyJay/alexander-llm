import { z } from "zod"
import { EntityMetaSchema } from "./meta"

export const PageKindSchema = z.enum(["entity", "concept", "synthesis", "notebook", "run"])

export const PageSchema = EntityMetaSchema.extend({
  kind: PageKindSchema,
  title: z.string(),
  vaultPath: z.string(),
  status: z.enum(["draft", "compiled", "verified", "stale"]),
  claimIds: z.array(z.string()),
  backlinks: z.array(z.string()),
  /** Present on compiles after product-10; absent on older vault pages */
  compileMode: z.enum(["llm", "passthrough"]).optional(),
})

// claimIds is always [] until claim extraction is implemented — intentional placeholder.

export type Page = z.infer<typeof PageSchema>
export type PageKind = z.infer<typeof PageKindSchema>
