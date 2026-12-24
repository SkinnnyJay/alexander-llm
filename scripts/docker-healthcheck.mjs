#!/usr/bin/env node
// Container health probe: exits 0 when the URL answers with a 2xx status, 1 otherwise.
// Used by the web image's HEALTHCHECK and docker-compose.yml.
//
//   HEALTHCHECK_URL   full URL to probe (overrides everything below)
//   HEALTHCHECK_HOST  host to probe (default 127.0.0.1)
//   PORT              port the server listens on (default 3000)
//   HEALTHCHECK_PATH  path to probe (default /api/health)
//   HEALTHCHECK_TIMEOUT_MS  give up after this long (default 4000)
import { get } from "node:http"

const DEFAULT_HOST = "127.0.0.1"
const DEFAULT_PORT = "3000"
const DEFAULT_PATH = "/api/health"
const DEFAULT_TIMEOUT_MS = 4000
const HTTP_OK_MIN = 200
const HTTP_OK_MAX = 299

const { env } = process
const url =
  env.HEALTHCHECK_URL ??
  `http://${env.HEALTHCHECK_HOST ?? DEFAULT_HOST}:${env.PORT ?? DEFAULT_PORT}${env.HEALTHCHECK_PATH ?? DEFAULT_PATH}`
const timeout = Number(env.HEALTHCHECK_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS)

get(url, { timeout }, (response) => {
  response.resume()
  const healthy = response.statusCode >= HTTP_OK_MIN && response.statusCode <= HTTP_OK_MAX
  process.exit(healthy ? 0 : 1)
})
  .on("timeout", () => process.exit(1))
  .on("error", () => process.exit(1))
