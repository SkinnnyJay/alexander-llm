#!/usr/bin/env node
const { spawnSync } = require("node:child_process")
const path = require("node:path")
const tsxCli = require.resolve("tsx/cli")
const entry = path.join(__dirname, "..", "src", "server.ts")
const r = spawnSync(process.execPath, [tsxCli, entry, ...process.argv.slice(2)], {
  stdio: "inherit",
})
process.exit(r.status ?? 1)
