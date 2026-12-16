#!/usr/bin/env tsx
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { ensureCliTools } from "./ensure-cli-tools"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
ensureCliTools(ROOT)
