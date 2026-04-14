#!/usr/bin/env bash
set -euo pipefail
# Requires: Docker, initialized vault (pnpm setup:vault), VAULT_PATH in env or .env.local
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
# Force vault path so parent env / pnpm injections cannot point at the monorepo root.
export VAULT_PATH="$ROOT/labwiki/vault"
CFG="${ROOT}/fixtures/labwiki-mini-repo/research.yaml"
WS="${ROOT}/fixtures/labwiki-mini-repo"
node "${ROOT}/apps/cli/bin/compendium.cjs" research --config "$CFG" --workspace "$WS"
