This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## CI and release

- Every pull request to `main` runs `.github/workflows/release-pipeline.yml`. The `Protect main` ruleset (no deletion, no force push, pull request required) also requires these two status checks to pass before a merge:
  - `Layers 1, 2 & 4 — Unit, Integration, Static Security & Build`
  - `Layers 3 & 4 — Playwright E2E, WCAG AA A11y & Runtime Security`
- Auto-merge is allowed: a pull request with auto-merge turned on merges as soon as both checks pass.
- After a merge, Vercel builds Production from Git but promotes it to https://certify.qualiadept.eu only after the `Strictly-Gated Release Gate` job (it needs both test jobs) passes on the merge commit (Vercel Deployment Checks).
- The three job names are pinned in `tests/security/ci-pipeline.test.ts`. If you rename a job, update the ruleset and the Vercel Deployment Check too, or merges and releases will wait for a check that never reports.
- A pull request that changes only `AGENTS.md`, `CLAUDE.md` or `.agents/**` skips the pipeline, so its required checks never report and it can't merge. Put such a change in a pull request that also changes another file.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
