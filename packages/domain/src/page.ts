import { z } from "zod"
import { EntityMetaSchema } from "./meta"

export const PageKindSchema = z.enum(["entity", "concept", "synthesis", "notebook", "run"])

export const PageSchema = EntityMetaSchema.extend({
  kind: PageKindSchema,
  title: z.string(),
  vaultPath: z.string(),
  status: z.enum(["draft", "compiled", "verified", "stale"]),
  /** Always [] until claim extraction ships — intentional placeholder */
  claimIds: z.array(z.string()),
  backlinks: z.array(z.string()),
  /** Absent on pages compiled by older versions */
  compileMode: z.enum(["llm", "passthrough"]).optional(),
})

export type Page = z.infer<typeof PageSchema>
export type PageKind = z.infer<typeof PageKindSchema>
