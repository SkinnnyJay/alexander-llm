import { compileConceptPage } from "./concept"

export type CompilerResult = { title: string; content: string; claimIds: string[] }

export async function compile(
  pageKind: string,
  rawContent: string,
  sourceId: string,
): Promise<CompilerResult> {
  switch (pageKind) {
    case "concept":
      return compileConceptPage(rawContent, sourceId)
    default:
      throw new Error(`No compiler for pageKind: ${pageKind}`)
  }
}
