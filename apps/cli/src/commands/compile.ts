import { compilePage } from "@alexander-llm/application"
import { DEFAULT_BRANCH } from "@alexander-llm/contracts"
import { type PageKind, PageKindSchema } from "@alexander-llm/domain"
import { buildPorts } from "../di"
import { cliRequest } from "../output"

export async function runCompile(
  sourceId: string,
  pageKind: PageKind = PageKindSchema.enum.concept,
) {
  const { vault, processing } = await buildPorts()

  return compilePage(cliRequest({ sourceId, pageKind, branch: DEFAULT_BRANCH }), {
    vault,
    processing,
  })
}
