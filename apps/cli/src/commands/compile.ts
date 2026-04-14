import { randomUUID } from "crypto"
import { compilePage } from "@alexander-llm/application"
import { buildPorts } from "../di"
import type { PageKind } from "@alexander-llm/domain"

export async function runCompile(sourceId: string, pageKind: PageKind = "concept") {
  const { vault, processing } = await buildPorts()

  return compilePage(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { sourceId, pageKind, branch: "main", force: false },
    },
    { vault, processing },
  )
}
