import { z } from "zod"

export const AppErrorSchema = z.object({
  code: z.string(),
  kind: z.enum(["domain", "infra", "transport", "validation"]),
  message: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  cause: z.string().optional(),
})

export type AppError = z.infer<typeof AppErrorSchema>
