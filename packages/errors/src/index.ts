export { type ErrorCode, ErrorCodes } from "./codes"
export { type AppError, AppErrorSchema, ErrorKinds } from "./schema"

import { type AppError, AppErrorSchema } from "./schema"

export function isAppError(e: unknown): e is AppError {
  return AppErrorSchema.safeParse(e).success
}

export function createError(
  code: string,
  kind: AppError["kind"],
  message: string,
  context?: Record<string, unknown>,
  cause?: unknown,
): AppError {
  return {
    code,
    kind,
    message,
    ...(context ? { context } : {}),
    ...(cause !== undefined && cause !== null ? { cause: String(cause) } : {}),
  }
}
