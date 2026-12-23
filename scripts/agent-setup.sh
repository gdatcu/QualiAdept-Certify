#!/usr/bin/env bash
# Prepares a fresh Linux machine (e.g. a Google Antigravity remote agent) to run scripts/check.sh.
# Run automatically through .agents/environment.json; safe to run again.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 1

FAIL=0
# CI uses Node.js 22; Next.js 16 needs at least 20.9
if ! command -v node > /dev/null; then
  echo "ERROR: Node.js is missing (CI uses Node.js 22)"; exit 1
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "ERROR: Node.js $(node -v) is too old (CI uses Node.js 22)"; FAIL=1
fi

# Same install as CI. postinstall runs prisma generate, which needs no database.
npm ci --no-audit --no-fund || { echo "ERROR: npm ci failed"; FAIL=1; }

echo "--- Tool versions"
node -v; npm -v; npx --no-install vitest --version || true; npx --no-install next --version || true
exit $FAIL
