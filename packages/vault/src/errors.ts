import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"

export function writeFailed(cause: unknown) {
  return createError(ErrorCodes.VAULT_WRITE_FAILED, ErrorKinds.infra, String(cause), {}, cause)
}

export function readFailed(message: string, cause?: unknown) {
  return createError(ErrorCodes.VAULT_READ_FAILED, ErrorKinds.infra, message, {}, cause)
}

export function policyDenied(message: string) {
  return createError(ErrorCodes.POLICY_DENIED, ErrorKinds.domain, message)
}

export function pathEscape(message: string) {
  return createError(ErrorCodes.PATH_ESCAPE, ErrorKinds.domain, message)
}
