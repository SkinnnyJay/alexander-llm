#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const MANIFEST = "package.json"
const WORKSPACE_ROOTS = ["apps", "packages"]
const missing = []

function checkPkg(file) {
  const j = JSON.parse(readFileSync(file, "utf8"))
  if (!j.license) missing.push(file)
  else if (String(j.license).toUpperCase() !== "MIT") {
    missing.push(`${file} (license=${j.license}, expected MIT)`)
  }
}

checkPkg(MANIFEST)
for (const root of WORKSPACE_ROOTS) {
  for (const name of readdirSync(root)) {
    const dir = join(root, name)
    if (!statSync(dir).isDirectory()) continue
    const pkg = join(dir, MANIFEST)
    try {
      checkPkg(pkg)
    } catch {
      /* no package.json */
    }
  }
}

if (missing.length) {
  console.error(`License check failed:\n${missing.map((m) => `  - ${m}`).join("\n")}`)
  process.exit(1)
}
console.log("check:licenses OK (MIT on root + workspace packages)")
