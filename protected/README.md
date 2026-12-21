# Protected course content

The grading rules (`prisma/seed.ts`) and the tests that contain copies of the rules or
reference solutions are **not stored readable** in this public repository. They are kept
encrypted in `protected/content.enc` (AES-256-GCM). `manifest.json` lists the files.

## Key

`CURRICULUM_KEY` (32 random bytes, base64):

- GitHub: repository secret `CURRICULUM_KEY` (used by the release pipeline and the curriculum sync).
- Locally: one line in `.env`: `CURRICULUM_KEY=...`
- Keep a copy in your password manager. Without the key the files cannot be recovered.

## Commands

```bash
npm run protected:decrypt   # write the plain files (they are git-ignored)
npm run protected:status    # which plain files differ from the encrypted copy
npm run protected:encrypt   # after editing: save the changes, then commit protected/content.enc
```

`decrypt` never overwrites local edits that are not encrypted yet (use `-- --force` to discard them).
`npm run db:prod:sync` and `npm run db:staging:sync` decrypt automatically before seeding.

## Limits

Versions committed before 21 Dec 2026 are still readable in the git history.
Change the rules (IDs, selectors, patterns) for the next cohort so the old ones stop working.
