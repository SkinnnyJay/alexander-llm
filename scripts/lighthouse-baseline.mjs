#!/usr/bin/env node
/**
 * Measure a Lighthouse baseline against a running web server.
 *
 *   pnpm build:web && pnpm start:web &
 *   pnpm lighthouse:baseline
 *
 * Writes docs/perf-baseline.md. Exits 2 if LCP exceeds budget.
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"

const URL = process.env.LIGHTHOUSE_URL ?? "http://127.0.0.1:3000"
const DEFAULT_LCP_BUDGET_MS = 4000
const LCP_BUDGET_MS = Number(process.env.LIGHTHOUSE_LCP_BUDGET_MS ?? DEFAULT_LCP_BUDGET_MS)
const PERCENT = 100
const OUT = resolve(process.cwd(), "docs/perf-baseline.md")

const NOT_AVAILABLE = "n/a"

function percent(score) {
  return score == null ? NOT_AVAILABLE : (score * PERCENT).toFixed(0)
}

function milliseconds(value) {
  return Number.isFinite(value) ? Math.round(value) : NOT_AVAILABLE
}

function baselineReport({ perf, a11y, best, lcp, tbt }) {
  return `# Web perf baseline

Measured: ${new Date().toISOString()}
URL: \`${URL}\`
Tool: Lighthouse (desktop, headless)

| Metric | Value |
|--------|------:|
| Performance score | ${percent(perf)} |
| Accessibility score | ${percent(a11y)} |
| Best-practices score | ${percent(best)} |
| LCP (ms) | ${milliseconds(lcp)} |
| TBT (ms) | ${milliseconds(tbt)} |

**Budget:** LCP ≤ ${LCP_BUDGET_MS} ms (override with \`LIGHTHOUSE_LCP_BUDGET_MS\`).

Re-run: \`pnpm lighthouse:baseline\` (server must already be listening).
`
}

async function main() {
  let lighthouse
  try {
    lighthouse = (await import("lighthouse")).default
  } catch {
    console.error("Install deps: pnpm install (needs lighthouse + chrome-launcher)")
    process.exit(1)
  }
  const chromeLauncher = await import("chrome-launcher")

  const chrome = await chromeLauncher.launch({
    chromeFlags: ["--headless", "--no-sandbox", "--disable-gpu"],
  })
  try {
    const result = await lighthouse(URL, {
      port: chrome.port,
      output: "json",
      onlyCategories: ["performance", "accessibility", "best-practices"],
      formFactor: "desktop",
      screenEmulation: { disabled: true },
    })
    if (!result?.lhr) throw new Error("No Lighthouse result")
    const lhr = result.lhr
    const perf = lhr.categories.performance?.score
    const a11y = lhr.categories.accessibility?.score
    const best = lhr.categories["best-practices"]?.score
    const lcp = lhr.audits["largest-contentful-paint"]?.numericValue ?? NaN
    const tbt = lhr.audits["total-blocking-time"]?.numericValue ?? NaN

    const md = baselineReport({ perf, a11y, best, lcp, tbt })
    writeFileSync(OUT, md)
    console.log(md)
    if (Number.isFinite(lcp) && lcp > LCP_BUDGET_MS) {
      console.error(`LCP ${Math.round(lcp)}ms exceeds budget ${LCP_BUDGET_MS}ms`)
      process.exit(2)
    }
  } finally {
    await chrome.kill()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
