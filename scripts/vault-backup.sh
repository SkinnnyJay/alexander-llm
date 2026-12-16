#!/usr/bin/env bash
# vault-backup.sh — Create a git bundle backup of the vault repository.
#
# Usage:
#   scripts/vault-backup.sh [output-dir]
#
# The bundle file is a full clone-able backup of the vault git repo.
# Restore: git clone vault-backup-<date>.bundle restored-vault
set -euo pipefail

VAULT_PATH="${VAULT_PATH:-./labwiki/vault}"
# Made absolute here, because `git -C` below would resolve a relative path inside the vault.
OUTPUT_DIR="$(CDPATH='' cd -- "${1:-.}" && pwd)"
DATE="$(date +%Y%m%d-%H%M%S)"
BUNDLE_NAME="vault-backup-${DATE}.bundle"
BUNDLE_PATH="${OUTPUT_DIR}/${BUNDLE_NAME}"

if [ ! -d "${VAULT_PATH}/.git" ]; then
  echo "ERROR: No vault git repo at ${VAULT_PATH}" >&2
  echo "Run: pnpm setup:vault" >&2
  exit 1
fi

git -C "${VAULT_PATH}" bundle create "${BUNDLE_PATH}" --all
echo "✓ Vault backup: ${BUNDLE_PATH}"
echo "  Restore: git clone ${BUNDLE_PATH} restored-vault"
