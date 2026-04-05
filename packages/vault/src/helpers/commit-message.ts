export interface CommitMeta {
  actor?: string
  requestId?: string
  occurredAt?: string
}

export function formatCommitMessage(subject: string, meta?: CommitMeta): string {
  const lines = [subject, ""]
  if (meta?.actor) lines.push(`actor: ${meta.actor}`)
  if (meta?.requestId) lines.push(`requestId: ${meta.requestId}`)
  if (meta?.occurredAt) lines.push(`occurredAt: ${meta.occurredAt}`)
  return lines.join("\n").trimEnd()
}
