# QualiAdept Certify

QualiAdept Certify (https://certify.qualiadept.eu) is the graded part of the QualiAdept course "Testare Automată: TypeScript & Playwright", a course in QA test automation with TypeScript and Playwright. Learners write the code for each practical assignment in the browser, Certify grades it automatically, and the result goes to their progress and their portfolio. A learner who passes every practical assignment at 100% gets a certificate of achievement that anyone can check on a public verification page.

Who it is for:

- **Learners of the course**: sign in with GitHub, submit code, get feedback in English or Romanian, and keep a portfolio of their work.
- **Trainers**: follow each learner's progress and submissions.
- **Anyone checking a certificate**: open `/verify/<id>` (the QR code on the PDF links there). No account is needed.

The certificate is a certificate of achievement for this course. It is not an ISTQB certificate and not an accredited qualification.

## Stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- PostgreSQL through Prisma 6 (Supabase in production)
- next-auth v4: sign-in with GitHub OAuth, JWT sessions
- next-intl: English and Romanian (`src/messages/en.json`, `src/messages/ro.json`)
- Monaco editor for the code in the browser, `@react-pdf/renderer` for the certificate PDF
- Vitest and Testing Library; Playwright with axe-core for the end-to-end and WCAG AA checks
- Hosted on Vercel

Main folders: `src/app` (pages under `src/app/[locale]`, API routes under `src/app/api`), `src/lib` (grading, auth, certificate, CSP), `src/components`, `src/messages`, `prisma/schema.prisma`, `protected/` (encrypted course content), `tests/`, `scripts/`.

## How grading works

- **Static modules** are graded with regex and DOM rules (`src/lib/static-evaluator.ts`).
- **Dynamic modules** first pass the same rules (Stage 1). Then the learner's Playwright tests run in real Chromium in a separate, private runner repository, started by `src/lib/dynamic-runner.ts`; the result comes back through a signed callback. Learner code never runs on Vercel.
- `src/lib/test-integrity.ts` rejects test code that never runs and requires a minimum number of passing tests.
- Feedback always has the shape `{ status, score, feedback: [{ check, passed, message }] }`.

## How the grading rules stay private

This repository is public, but the grading rules and the reference solutions are not readable in it:

- The files that hold them (the curriculum seed `prisma/seed.ts` and the tests that contain rules or reference solutions) are listed in `protected/manifest.json`, are git-ignored, and are committed only as one encrypted bundle, `protected/content.enc` (AES-256-GCM).
- The key, `CURRICULUM_KEY`, is a GitHub Actions secret used only by the release pipeline and the curriculum sync. It is never committed, and nobody else needs it.
- The browser only receives the display fields of a rule (`toPublicRules()` in `src/lib/public-rules.ts`), never the rule itself.
- `tests/security/protectedContent.test.ts` checks on every pull request that every protected file is git-ignored and that the bundle holds no readable rules.

Without the key the protected files are simply missing from your checkout, and that is expected: the app builds and runs, and the public tests run. See `protected/README.md` for the maintainer's commands.

## Local setup

You need Node.js 22 (the version CI uses), a local PostgreSQL database (CI uses PostgreSQL 17) and, to sign in, your own GitHub OAuth app.

```bash
git clone https://github.com/gdatcu/QualiAdept-Certify.git
cd QualiAdept-Certify
npm ci
cp .env.example .env
```

Then fill in `.env` with values for your own machine. The values below are placeholders that only show the format:

```bash
DATABASE_URL="postgresql://user:password@localhost:5432/qualiadept?schema=public"
DIRECT_URL="postgresql://user:password@localhost:5432/qualiadept?schema=public"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="replace-with-a-random-string-of-32-or-more-characters"
GITHUB_ID="your-github-oauth-client-id"
GITHUB_CLIENT_SECRET="your-github-oauth-client-secret"
```

- Create the GitHub OAuth app under GitHub → Settings → Developer settings → OAuth Apps, with the homepage `http://localhost:3000` and the callback URL `http://localhost:3000/api/auth/callback/github`.
- Leave `EVAL_RUNNER_TOKEN` and `EVAL_CALLBACK_SECRET` empty: dynamic modules then stop after Stage 1, and nothing is sent to the runner. Optional integrations (`DISCORD_WEBHOOK_URL`, `GOOGLE_GENERATIVE_AI_API_KEY`) can stay empty too.
- Never point a local setup at the production database or the production OAuth app.

Create the tables and start the app:

```bash
npx prisma db push
npm run dev
```

Open http://localhost:3000. Without the encrypted curriculum the database has no modules, so the dashboard shows no assignments.

## Tests

```bash
bash scripts/check.sh        # TypeScript, ESLint (no warnings allowed), all Vitest suites
bash scripts/check.sh full   # also the production dependency audit and the production build
```

`scripts/check.sh` replaces every connection setting with a local placeholder, so it never touches a real database or site, and it skips the one public test that needs the encrypted curriculum. The single steps are also available as scripts: `npm run lint -- --max-warnings 0`, `npm test`, `npm run test:security`, `npm run build`.

CI runs all of this on every pull request, plus what only works with the key: the encrypted grading-rule and reference-solution tests, and the Playwright end-to-end, accessibility (WCAG AA) and runtime security suite (`npm run test:e2e`, against a seeded PostgreSQL database).

## CI and release

- Every pull request to `main` runs `.github/workflows/release-pipeline.yml`. The `Protect main` ruleset (no deletion, no force push, pull request required) also requires these two status checks to pass before a merge:
  - `Layers 1, 2 & 4 — Unit, Integration, Static Security & Build`
  - `Layers 3 & 4 — Playwright E2E, WCAG AA A11y & Runtime Security`
- Auto-merge is allowed: a pull request with auto-merge turned on merges as soon as both checks pass.
- After a merge, Vercel builds Production from Git but promotes it to https://certify.qualiadept.eu only after the `Strictly-Gated Release Gate` job (it needs both test jobs) passes on the merge commit (Vercel Deployment Checks).
- The three job names are pinned in `tests/security/ci-pipeline.test.ts`. If you rename a job, update the ruleset and the Vercel Deployment Check too, or merges and releases will wait for a check that never reports.
- A pull request that changes only `AGENTS.md`, `CLAUDE.md` or `.agents/**` skips the pipeline, so its required checks never report and it can't merge. Put such a change in a pull request that also changes another file.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md). Please don't open a public issue for it.

## Licence

All rights reserved. The code is public so that it can be read; using, copying or redistributing any part of it, the encrypted course content in `protected/` included, needs George-Cristian Datcu's written permission. Third-party fonts, images and agent skills keep their own licences. See [LICENSE](LICENSE).
