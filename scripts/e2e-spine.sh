#!/usr/bin/env bash
# End-to-end: temp vault → ingest file → compile → answer (no LLM keys required for deterministic path).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export VAULT_PATH="${ROOT}/.tmp/e2e-spine-vault"
# Force deterministic/offline answer path (no LLM) even if repo .env has keys.
E2E_CLEAN=(env VAULT_PATH="$VAULT_PATH" OPENAI_API_KEY= ANTHROPIC_API_KEY= COMP_LLM_PROVIDER=)
rm -rf "$VAULT_PATH"
"${E2E_CLEAN[@]}" pnpm exec tsx "$ROOT/scripts/setup-vault.ts"
STAGE_INBOX="${ROOT}/.tmp/e2e-spine-inbox"
rm -rf "$STAGE_INBOX"
mkdir -p "$STAGE_INBOX"
NOTE="${STAGE_INBOX}/e2e-note.md"
printf '# E2E spine\n\nunique-xyzzy-phrase-for-retrieval.\n' >"$NOTE"
CLI=(node "$ROOT/apps/cli/bin/compendium.cjs")
OUT="$("${E2E_CLEAN[@]}" "${CLI[@]}" ingest file "$NOTE" 2>&1)" || true
echo "$OUT"
SID="$(echo "$OUT" | sed -n 's/.*✓ \(src_[a-f0-9]*\).*/\1/p')"
if [[ -z "$SID" ]]; then
  echo "e2e-spine: could not parse sourceId from ingest output" >&2
  exit 1
fi
"${E2E_CLEAN[@]}" "${CLI[@]}" compile "$SID"
ANS="$("${E2E_CLEAN[@]}" "${CLI[@]}" answer -q "unique-xyzzy-phrase-for-retrieval" 2>&1)" || true
echo "$ANS"
if ! echo "$ANS" | grep -q "unique-xyzzy-phrase-for-retrieval"; then
  echo "e2e-spine: answer output did not contain expected phrase" >&2
  exit 1
fi
echo "e2e-spine: OK"
