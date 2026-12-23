#!/usr/bin/env bash
# Vampiee AI - local launcher (Mac / Linux)
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js not found. Install Node.js 20+ from https://nodejs.org then run again."
  exit 1
fi
exec node scripts/start-local.mjs "$@"
