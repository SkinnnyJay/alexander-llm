export { AppErrorSchema, type AppError } from "./schema"
export { ErrorCodes, type ErrorCode } from "./codes"
import { AppErrorSchema, type AppError } from "./schema"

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
