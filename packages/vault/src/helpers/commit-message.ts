export interface CommitMeta {
  actor?: string
  requestId?: string
  occurredAt?: string
}

const BREAKS = /[\p{Cc}\p{Zl}\p{Zp}\s]+/gu

/**
 * Collapses every run of whitespace and control characters (newlines included) to one
 * space, so text from users or an LLM cannot start a new line and forge a trailer.
 */
function singleLine(text: string): string {
  return text.replace(BREAKS, " ").trim()
}

export function formatCommitMessage(subject: string, meta?: CommitMeta): string {
  const lines = [singleLine(subject), ""]
  if (meta?.actor) lines.push(`actor: ${singleLine(meta.actor)}`)
  if (meta?.requestId) lines.push(`requestId: ${singleLine(meta.requestId)}`)
  if (meta?.occurredAt) lines.push(`occurredAt: ${singleLine(meta.occurredAt)}`)
  return lines.join("\n").trimEnd()
}
