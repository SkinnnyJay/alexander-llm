import { z } from "zod"

/** Web `GET /api/vault-file?path=` — vault-relative markdown path (e.g. `wiki/foo.md`). */
export const VaultFileHttpQuerySchema = z.object({
  path: z.string().min(1),
})

export type VaultFileHttpQuery = z.infer<typeof VaultFileHttpQuerySchema>
