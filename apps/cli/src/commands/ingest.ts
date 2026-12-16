import { randomUUID } from "node:crypto"
import { ingestSource } from "@alexander-llm/application"
import { buildPorts } from "../di"

export async function runIngest(uri: string) {
  const { vault, intake } = await buildPorts()

  return ingestSource(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { uri, priority: "normal" },
    },
    { vault, intake },
  )
}
