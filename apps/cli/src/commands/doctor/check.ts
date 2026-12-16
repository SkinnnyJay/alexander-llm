export const Status = { ok: "ok", warn: "warn", fail: "fail" } as const

export type CheckStatus = (typeof Status)[keyof typeof Status]

export interface Check {
  name: string
  status: CheckStatus
  message: string
  fixHint?: string
}

function check(name: string, status: CheckStatus, message: string, fixHint?: string): Check {
  return fixHint ? { name, status, message, fixHint } : { name, status, message }
}

export function passed(name: string, message: string): Check {
  return check(name, Status.ok, message)
}

export function warned(name: string, message: string, fixHint?: string): Check {
  return check(name, Status.warn, message, fixHint)
}

export function failed(name: string, message: string, fixHint?: string): Check {
  return check(name, Status.fail, message, fixHint)
}
