import { randomUUID } from "node:crypto"
import { compilePage } from "@alexander-llm/application"
import type { PageKind } from "@alexander-llm/domain"
import { buildPorts } from "../di"

export async function runCompile(sourceId: string, pageKind: PageKind = "concept") {
  const { vault, processing } = await buildPorts()

  return compilePage(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { sourceId, pageKind, branch: "main" },
    },
    { vault, processing },
  )
}
