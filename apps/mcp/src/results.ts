import { randomUUID } from "node:crypto"
import { ActorSchema } from "@alexander-llm/contracts"
import type { z } from "zod"

export function mcpRequest<T>(payload: T) {
  return {
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: ActorSchema.enum.mcp,
    payload,
  }
}

export function textResult(obj: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] }
}

export function errResult(message: string) {
  return { isError: true as const, content: [{ type: "text" as const, text: message }] }
}

type Outcome = { ok: true; data: unknown } | { ok: false; error: { message: string } }

export function toResult(response: Outcome) {
  return response.ok ? textResult(response.data) : errResult(response.error.message)
}

type ToolResult = ReturnType<typeof toResult>

/** Validates the tool arguments, then runs any sandbox checks before the handler. */
export function guarded<S extends z.ZodType>(
  schema: S,
  handle: (input: z.infer<S>) => Promise<ToolResult>,
  checkSandbox?: (input: z.infer<S>) => void,
) {
  return async (args: unknown): Promise<ToolResult> => {
    const parsed = schema.safeParse(args)
    if (!parsed.success) return errResult(parsed.error.message)
    try {
      checkSandbox?.(parsed.data)
    } catch (e) {
      return errResult(String(e))
    }
    return handle(parsed.data)
  }
}
