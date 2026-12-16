import { ingestSource } from "@alexander-llm/application"
import { PrioritySchema } from "@alexander-llm/contracts"
import { buildPorts } from "../di"
import { cliRequest } from "../output"

export async function runIngest(uri: string) {
  const { vault, intake } = await buildPorts()

  return ingestSource(cliRequest({ uri, priority: PrioritySchema.enum.normal }), {
    vault,
    intake,
  })
}
