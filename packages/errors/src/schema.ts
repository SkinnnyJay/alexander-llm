import { z } from "zod"

const ErrorKindSchema = z.enum(["domain", "infra", "transport", "validation"])

export const ErrorKinds = ErrorKindSchema.enum

export const AppErrorSchema = z.object({
  code: z.string(),
  kind: ErrorKindSchema,
  message: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  cause: z.string().optional(),
})

export type AppError = z.infer<typeof AppErrorSchema>
