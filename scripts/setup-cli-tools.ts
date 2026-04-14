#!/usr/bin/env tsx
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"
import { ensureCliTools } from "./ensure-cli-tools"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
ensureCliTools(ROOT)
