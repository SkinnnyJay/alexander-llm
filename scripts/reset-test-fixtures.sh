#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "${ROOT}/.tmp"/*
echo "Cleared ${ROOT}/.tmp"
