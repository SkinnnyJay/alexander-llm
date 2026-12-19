import { HttpStatus } from "@/lib/http"

const MESSAGES = {
  invalid: "Invalid password",
  throttled: "Too many failed attempts. Try again later.",
  server: "The server hit an error. Try again.",
} as const

export function loginErrorMessage(status: number): string {
  if (status === HttpStatus.tooManyRequests) return MESSAGES.throttled
  if (status >= HttpStatus.internalError) return MESSAGES.server
  return MESSAGES.invalid
}
