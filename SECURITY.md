# Security policy

## Supported versions

Only the current `main` branch is supported. It is what runs in production at https://certify.qualiadept.eu, and every fix is released from it. There are no other released versions.

## Reporting a vulnerability

Please report security problems privately, not in a public issue, discussion or pull request.

1. Open the [Security tab](https://github.com/gdatcu/QualiAdept-Certify/security) of this repository.
2. Click **Report a vulnerability** (or go straight to https://github.com/gdatcu/QualiAdept-Certify/security/advisories/new).
3. Describe the problem. Only you and the maintainer can see the report.

A useful report says:

- what is affected (page, API route, file or workflow),
- the steps to reproduce it,
- what an attacker could do with it,
- anything you already know about a fix.

The maintainer replies in the report. The fix goes through a normal pull request and reaches production once CI passes. When it is live, the advisory can be published, with credit to you if you want it.

## While you look

- Use only your own account. Don't read, change or delete other learners' data or submissions.
- Don't run load tests or high-volume automated scans: the grading routes are rate-limited and run real browser jobs.
- If you find a way to read the grading rules or the reference solutions, report it and don't share what you saw.
- Problems in GitHub, Vercel or Supabase themselves belong to those vendors. How Certify uses them is in scope.
