#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "${ROOT}/.tmp"/*
mkdir -p "${ROOT}/.tmp/PDFS"
# Optional derived SQLite (if enabled later)
find "${ROOT}" -path "*/node_modules" -prune -o -name "retrieval.sqlite" -print 2>/dev/null | while read -r f; do
  rm -f "$f"
done
echo "Cleared .tmp and any retrieval.sqlite under ${ROOT} (excluding node_modules)."
