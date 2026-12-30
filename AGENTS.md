# AGENTS.md: rules for AI agents in this repo

This file is read automatically by Google Antigravity (and other coding agents) in every conversation. `CLAUDE.md` points here.

## The repo
- **QualiAdept Certify** (https://certify.qualiadept.eu): the graded layer of the QualiAdept QA automation course. Learners submit code in the browser; it is graded in two stages and saved to their progress and public portfolio.
- Stack: Next.js 16 (App Router), TypeScript, Prisma 6 on Supabase Postgres, next-auth v4 (GitHub OAuth, JWT), next-intl with English and Romanian (`src/messages/en.json`, `src/messages/ro.json`). Hosted on Vercel.
- **Grading.** STATIC modules: regex and DOM rules only (`src/lib/static-evaluator.ts`). DYNAMIC modules: the same Stage 1 rules, then the learner's spec runs in real Chromium in the private repo `gdatcu/qualiadept-eval-runner` (dispatched by `src/lib/dynamic-runner.ts`, results come back through a signed callback). `src/lib/test-integrity.ts` rejects code that never runs and requires a minimum number of passing tests.
- **Protected content.** The grading rules (`prisma/seed.ts`) and the tests that hold reference solutions are listed in `protected/manifest.json`, git-ignored, and committed only encrypted in `protected/content.enc`. Only CI has the key. On your machine these files are missing, and that is expected.
- CI: `.github/workflows/release-pipeline.yml` (two jobs in parallel: lint, unit, integration, security, npm audit and build; and Playwright E2E + WCAG AA, which builds its own bundle and caches the Chromium browser; then the release gate, which needs both). `sync-curriculum.yml` and `supabase-backup.yml` touch the production database and are run only by the owner.

## Your role: tester and reviewer only
The code is written by the owner's other assistant. Your job is to **review the diff**, then report.

**CI is the test of record.** GitHub Actions (`release-pipeline.yml`) runs every check on every pull request, including the encrypted grading tests only CI can decrypt, and `main` requires both test jobs to pass. Nothing is merged unless all of it is green on exactly the pull request's head commit, so do not run the same tests again here: it only tests the code twice (see "How to review a branch").

Hard rules:
1. **Do not change the repo.** No edits, commits, pushes, merges, rebases, branch deletions or force pushes, and no pull requests. Never touch `main`. If a fix is obvious, describe it in your report (file, line, what to change) instead of applying it.
2. **Do not change GitHub settings**, secrets, workflows or releases, and do not run, re-run or cancel workflow runs.
3. **No real database, no deploys.** Do not create a `.env` file, do not set `DATABASE_URL` to anything but the local placeholder `scripts/check.sh` uses, and never run `npm run db:*`, `npm run admin:*`, `prisma db push`, `prisma migrate`, `vercel` or any script that connects to Supabase or Vercel.
4. **Protected content stays protected.** Do not try to decrypt `protected/content.enc` or ask for `CURRICULUM_KEY`. Never print, copy or commit grading rules or reference solutions. If a diff adds a file that holds grading rules or a reference solution outside the encrypted bundle, that is a blocker.
5. **Production is read-only.** Against https://certify.qualiadept.eu, https://tasktracker.qualiadept.eu and the runner, make only read-only GET requests, and only when the prompt asks you to check the live site. Never call `/api/validate/*`, never sign in, never submit code.
6. **No secrets in output.** Do not print environment variables, tokens or `.env` files.
7. **Non-interactive commands only** (`CI=1`, `--yes`), so nothing waits for input.
8. **Stay small.** Read the diff, report. Do not explore unrelated files or refactor anything.

## How to review a branch
```bash
git fetch --force --tags origin
git checkout <branch>             # reading a branch is fine; confirm HEAD is the commit named in the prompt
git diff --stat origin/main...HEAD
git diff origin/main...HEAD       # the change to review
```
- **Do not run `scripts/agent-setup.sh` or `scripts/check.sh` by default.** CI (`release-pipeline.yml`, on every pull request) runs ESLint with `--max-warnings 0`, every Vitest suite with coverage, the production audit and the Next.js production build (which type-checks the app), plus what can never run here: the encrypted grading-rule and reference-solution tests (`module-NN-validation`, `test-integrity-references`, `curriculum-seed`) and the Playwright E2E / accessibility / runtime-security suite.
- Only `tsc --noEmit` over files outside the app (tests, scripts) is not in CI: read the types in the diff instead.
- Run something only when the prompt asks for it: to reproduce a CI failure (`bash scripts/agent-setup.sh` once, then only that test: `npx vitest run <file> -t "<name>"`). `bash scripts/check.sh [full]` stays available for that.
- **Lint.** `main` is lint-clean with no warnings, and CI fails on any warning. A rule that can't be met without a behaviour change gets an `eslint-disable-next-line <rule> -- <reason>` comment, never a silent disable: flag one without a reason.
- `npm run dev` re-adds the Next.js block at the end of this file. Leave that block as it is.

## Use the plan's usage carefully
- Do what the prompt asks. Explore other files or suggest a refactor only when it is needed to explain a failure or a finding, and say why.
- Start with `git diff --stat`, then read only the changed files.
- Run no tests unless the prompt asks for one (see "How to review a branch"). When it does, run only that test, and do not re-run steps that passed.
- Do not open the browser, use helpers or subagents, or start `/swarm` unless the prompt asks for a visual check.
- Keep reports short, with only the relevant log lines.
- If a failure is still unclear after 2 attempts, stop and report what you found.

## What to review
- **Security first.** User-submitted code is never executed on Vercel. The runner safety gate still blocks `process.env`, `fs`, `child_process`, `os` and `eval` in every executed file. Only display fields of the grading rules reach the browser (`toPublicRules()`). API routes check the session and the role (STUDENT / TRAINER / ADMIN) on the server. No hard-coded secrets or fallback secrets. Rendered user content is escaped (no XSS on the trainer panel or portfolio pages).
- **Grading changes.** Rules stay bound to one test where the requirement is about one test. Comment stripping stays string-aware. A change to grading logic comes with unit tests; the encrypted variant tests run in CI. Flag anything that would let a learner pass without the required code really running.
- **EN/RO parity.** Every new message key exists in both `en.json` and `ro.json`, and the UI does not hard-code text in one language. Romanian uses ș and ț with a comma below (not ş/ţ with a cedilla), with natural grammar.
- **Next.js 16 and Prisma 6.** Use the APIs of these versions (see the Next.js block below). No schema change without a matching, safe migration path; flag any destructive database change as a blocker.
- **Serverless limits.** No synchronous API route that can run longer than about 10 s; long work goes to the runner.
- **Protected files.** Every file in `protected/manifest.json` is also listed in `.gitignore`.
- **Tests.** New behaviour has a test, and the test checks the right thing (read it; CI runs it). No test was weakened, skipped or removed to make it pass, and the coverage thresholds in `vitest.config.mts` were not lowered.
- **Feedback format.** Validation feedback keeps the shape `{ status, score, feedback: [{ check, passed, message }] }`.

## How to report
Post **one comment on the pull request** (if there is no PR yet, reply in the conversation). Keep it under about 60 lines and paste only the relevant log lines:

```
## Antigravity check: <branch> @ <short sha>
Result: PASS | FAIL

Tests: not run here (CI runs every check on this commit), or what the prompt asked you to run, with its result

### Failures (only when you ran something)
1. <test>: exact error, file:line, likely cause, suggested fix

### Review findings
1. [blocker | should-fix | nit] file:line: finding and suggested change

### Not checked
- what you could not run, and why

Model fit: <model> / <effort>: enough | lighter would do | needs stronger, and why (one line)
```

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
