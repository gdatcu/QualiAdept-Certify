#!/usr/bin/env bash
# Runs the checks a branch must pass before it is merged, on any Linux machine (used by the
# Antigravity test agent, see AGENTS.md). Same steps as the CI job "Layers 1, 2 & 4", without
# the encrypted grading content and without deploying. Prepare the machine once with
# scripts/agent-setup.sh.
#
#   bash scripts/check.sh         quick: TypeScript, ESLint (no warnings allowed), then the unit, data integrity, component, integration and security tests (Vitest)
#   bash scripts/check.sh full    also the production dependency audit and the Next.js production build
#
# Never touches a real database or site: every connection setting is replaced with a local
# placeholder, and nothing here needs CURRICULUM_KEY.
set -uo pipefail

MODE="${1:-quick}"
case "$MODE" in quick|full) ;; *) echo "Usage: bash scripts/check.sh [quick|full]"; exit 2 ;; esac
cd "$(git rev-parse --show-toplevel)" || exit 2

export CI=1
# Always local placeholders, never the production or staging database, auth or runner
unset DIRECT_URL GITHUB_ID GITHUB_CLIENT_SECRET EVAL_RUNNER_REPO EVAL_RUNNER_WORKFLOW EVAL_RUNNER_REF \
  EVAL_RUNNER_TOKEN EVAL_CALLBACK_SECRET EVAL_CALLBACK_BASE_URL DISCORD_WEBHOOK_URL \
  GOOGLE_GENERATIVE_AI_API_KEY CURRICULUM_KEY BASE_URL
export DATABASE_URL="postgresql://qualiadept:placeholder@127.0.0.1:5432/qualiadept_build"
export DIRECT_URL="$DATABASE_URL"
export NEXTAUTH_URL="http://127.0.0.1:3000"
export NEXTAUTH_SECRET="ci-build-placeholder-secret-32-chars"
export NEXT_PUBLIC_APP_URL="http://127.0.0.1:3000"

for f in .env .env.local .env.production; do
  [ -f "$f" ] && echo "WARN: $f exists. The placeholders above override its connection settings."
done

RESULTS=()
FAILED=0
step() {
  local name="$1"; shift
  local start=$SECONDS
  echo; echo "=== $name"
  if "$@"; then RESULTS+=("PASS  $name ($((SECONDS - start))s)")
  else RESULTS+=("FAIL  $name ($((SECONDS - start))s)"); FAILED=1; fi
}

# Same as the CI audit step: scripts/audit-prod.mjs allows only documented, dated exceptions
audit_prod() {
  if [ -f scripts/audit-prod.mjs ]; then node scripts/audit-prod.mjs
  else npm audit --omit=dev --audit-level=high; fi
}

# The grading rules (prisma/seed.ts) and the reference-solution tests are encrypted in
# protected/content.enc and only CI decrypts them. Without them, skip the one public test
# that reads prisma/seed.ts; the encrypted tests are simply not on disk.
VITEST_ARGS=()
if [ ! -f prisma/seed.ts ]; then
  VITEST_ARGS+=(--exclude tests/unit/data-integrity/curriculum-seed.test.ts)
  SKIPPED_SEED=1
fi

step "TypeScript (tsc --noEmit)" npx tsc --noEmit
step "ESLint (npm run lint, --max-warnings 0)" npm run lint -- --max-warnings 0
step "Vitest: unit, data integrity, component, integration, security" npx vitest run ${VITEST_ARGS[@]+"${VITEST_ARGS[@]}"}
if [ "$MODE" = full ]; then
  step "Production dependency audit (high/critical, documented exceptions)" audit_prod
  step "Next.js production build (prisma generate + next build)" npm run build
fi

echo
echo "=== Summary: $MODE check of $(git rev-parse --abbrev-ref HEAD) @ $(git rev-parse --short HEAD)"
printf '%s\n' "${RESULTS[@]}"
echo "Not run here (CI only):"
echo "- grading rules and reference solutions: encrypted (protected/content.enc), decrypted only in CI"
[ "${SKIPPED_SEED:-0}" = 1 ] && echo "- tests/unit/data-integrity/curriculum-seed.test.ts: reads the encrypted prisma/seed.ts"
echo "- Playwright E2E, WCAG AA and runtime security: need Postgres and the encrypted seed"
exit $FAILED
