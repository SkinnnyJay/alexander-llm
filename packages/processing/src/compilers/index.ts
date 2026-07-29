import { compileConceptPage, type CompileContext } from "./concept"
import { compileRunPage } from "./run"

export type CompileMode = "llm" | "passthrough"

export type CompilerResult = {
  title: string
  content: string
  claimIds: string[]
  mode: CompileMode
}

export async function compile(
  pageKind: string,
  rawContent: string,
  sourceId: string,
  ctx?: CompileContext,
): Promise<CompilerResult> {
  switch (pageKind) {
    case "concept":
    case "entity":
    case "synthesis":
    case "notebook":
      return compileConceptPage(rawContent, sourceId, ctx)
    case "run":
      return compileRunPage(rawContent, sourceId)
    default:
      throw new Error(`No compiler for pageKind: ${pageKind}`)
  }
}

export type { CompileContext } from "./concept"
