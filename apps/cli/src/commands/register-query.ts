import {
  answerQuestion,
  debateQuestion,
  searchKnowledge,
  verifyAnswer,
} from "@alexander-llm/application"
import { resolveLlmProvider } from "@alexander-llm/config"
import { SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"
import chalk from "chalk"
import type { Command } from "commander"
import { buildPorts } from "../di"
import { cliRequest, printZodError, unwrap } from "../output"

const PERCENT = 100
const QUESTION_FLAGS = "-q, --question <text>"

const VERDICT_COLORS = { keep: chalk.green, revise: chalk.yellow, reject: chalk.red }

async function search(query: string): Promise<void> {
  const parsed = SearchKnowledgePayloadSchema.safeParse({ query })
  if (!parsed.success) return printZodError("search", parsed.error)
  const p = await buildPorts()
  const r = unwrap(
    await searchKnowledge(cliRequest(parsed.data), {
      vaultPath: p.vaultPath,
      retrieval: p.retrieval,
    }),
  )
  for (const h of r.data.hits) {
    console.log(chalk.cyan(`${h.title}`) + chalk.dim(`  ${h.vaultPath}`))
    console.log(chalk.dim(`  ${h.snippet}`))
  }
  if (r.data.hits.length === 0) console.log(chalk.dim("No hits."))
}

async function answer(question: string, writeSynthesis: boolean): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await answerQuestion(cliRequest({ question, writeSynthesis }), {
      vaultPath: p.vaultPath,
      vault: p.vault,
      retrieval: p.retrieval,
      ...(resolveLlmProvider() ? { llm: p.llm } : {}),
    }),
  )
  console.log(r.data.answer)
  if (r.data.synthesisPath) console.log(chalk.dim(`\nSynthesis: ${r.data.synthesisPath}`))
}

async function verify(question: string, candidate: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await verifyAnswer(cliRequest({ question, answer: candidate }), {
      vaultPath: p.vaultPath,
      retrieval: p.retrieval,
      llm: p.llm,
    }),
  )
  const { verdict, overlapScore, hitCount, rationale } = r.data
  console.log(VERDICT_COLORS[verdict](`Verdict: ${verdict}`))
  console.log(chalk.dim(`Overlap: ${Math.round(overlapScore * PERCENT)}% | Hits: ${hitCount}`))
  console.log(rationale)
}

async function debate(question: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await debateQuestion(cliRequest({ question }), {
      vaultPath: p.vaultPath,
      retrieval: p.retrieval,
      ...(resolveLlmProvider() ? { llm: p.llm } : {}),
    }),
  )
  console.log(chalk.bold(`\nDebate: ${r.data.question}\n`))
  for (const pos of r.data.positions) {
    const icon = pos.stance === "pro" ? chalk.green("PRO") : chalk.red("CON")
    console.log(`${icon}  ${pos.summary}`)
    for (const ev of pos.evidence) console.log(chalk.dim(`     • ${ev}`))
  }
  console.log(chalk.cyan(`\nSynthesis: ${r.data.synthesis}`))
  if (r.data.hits.length > 0) {
    console.log(chalk.dim(`\n${r.data.hits.length} vault page(s) consulted.`))
  }
}

export function registerQueryCommands(program: Command): void {
  program
    .command("search <query>")
    .description("Search vault markdown (index → frontmatter → body; wiki then raw)")
    .action(search)

  program
    .command("answer")
    .description("Answer a question using vault retrieval (+ LLM when configured)")
    .requiredOption(QUESTION_FLAGS, "Question text")
    .option("--synthesis", "Write wiki/syntheses page with the answer")
    .action(async (opts: { question: string; synthesis?: boolean }) => {
      await answer(opts.question, Boolean(opts.synthesis))
    })

  program
    .command("verify")
    .description("Verify an answer against vault context (deterministic or LLM judge)")
    .requiredOption(QUESTION_FLAGS, "Original question")
    .requiredOption("-a, --answer <text>", "Answer to verify")
    .action(async (opts: { question: string; answer: string }) => {
      await verify(opts.question, opts.answer)
    })
}

export function registerDebateCommand(program: Command): void {
  program
    .command("debate")
    .description("Debate a question: pro/con positions + synthesis from vault context")
    .requiredOption(QUESTION_FLAGS, "Question to debate")
    .action(async (opts: { question: string }) => {
      await debate(opts.question)
    })
}
