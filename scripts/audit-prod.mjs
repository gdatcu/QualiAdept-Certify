#!/usr/bin/env node
/**
 * Production dependency audit for CI: runs `npm audit --omit=dev --json` and fails on any high or
 * critical advisory, like `npm audit --omit=dev --audit-level=high`, except the advisories listed in
 * EXCEPTIONS below. Each exception names one package, the exact advisory ids, a reason and an expiry
 * date. After that date the advisories fail the audit again, so an exception cannot be forgotten.
 *
 *   node scripts/audit-prod.mjs
 */
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const EXCEPTIONS = [
  {
    package: 'domutils',
    until: '2027-03-15',
    reason:
      'domutils <= 4.0.2 comes with cheerio 1.2.0, the latest cheerio release. The patched domutils 4.x ' +
      'breaks css-select 5 and cheerio-select 2.1.0 (tested 23 Dec 2026: the static grader returns empty ' +
      'results). The fix exists only on unreleased branches: cheerio main (domutils ^4.1.2, htmlparser2 ^12) ' +
      'and cheerio-select master (css-select ^7, domutils ^4.1.2); npm still has cheerio 1.2.0 and ' +
      'cheerio-select 2.1.0 (checked 29 Dec 2026, extended from 2027-01-31). Mitigated in ' +
      'src/lib/static-evaluator.ts: MAX_HTML_DEPTH and MAX_STATIC_PAYLOAD_CHARS. Remove this entry when ' +
      'both cheerio and cheerio-select release the new parser packages.',
    ids: [
      'GHSA-42h4-gpjh-8xhf',
      'GHSA-67qx-9g9r-35qr',
      'GHSA-qx47-vpjg-465w',
      'GHSA-f3vc-4w2g-4762',
      'GHSA-5pwf-qwq7-cwxj',
      'GHSA-pvqx-4ghw-x6gp',
      // Duplicate advisories GitHub published for the same issues on 4 Dec 2026
      'GHSA-7qxh-jj2g-65rc',
      'GHSA-fxr6-p9fv-8hh3',
      'GHSA-2ww3-39g3-hf3x',
      'GHSA-gvm7-35px-v4r9',
      'GHSA-446c-3835-9qww',
      'GHSA-2882-6qf8-39v6',
    ],
  },
];

const BLOCKING = new Set(['high', 'critical']);

/** True while `now` is on or before the exception's `until` day (UTC). */
function isActive(exception, now) {
  return now.getTime() <= Date.parse(`${exception.until}T23:59:59Z`);
}

/**
 * Decides the audit result from an `npm audit --json` report.
 * Returns { ok, blocking, allowed, error } where blocking/allowed list
 * { id, package, severity, title, until? } once per advisory.
 */
export function evaluateAudit(report, now = new Date(), exceptions = EXCEPTIONS) {
  if (!report || typeof report !== 'object') {
    return { ok: false, blocking: [], allowed: [], error: 'npm audit returned no report' };
  }
  if (report.error) {
    const summary = report.error.summary || report.error.code || 'unknown error';
    return { ok: false, blocking: [], allowed: [], error: `npm audit failed: ${summary}` };
  }
  if (!report.vulnerabilities || typeof report.vulnerabilities !== 'object') {
    return { ok: false, blocking: [], allowed: [], error: 'npm audit report has no "vulnerabilities" field' };
  }

  const seen = new Map();
  for (const entry of Object.values(report.vulnerabilities)) {
    for (const via of Array.isArray(entry?.via) ? entry.via : []) {
      // A string means "vulnerable because it depends on <package>"; that package's own entry holds the advisory.
      if (!via || typeof via !== 'object' || !BLOCKING.has(via.severity)) continue;
      const id = (String(via.url || '').match(/GHSA(?:-[0-9a-z]{4}){3}/i) || [`advisory-${via.source}`])[0];
      if (!seen.has(id)) seen.set(id, { id, package: via.name, severity: via.severity, title: via.title || '' });
    }
  }

  const blocking = [];
  const allowed = [];
  for (const advisory of seen.values()) {
    const exception = exceptions.find(
      (e) => e.package === advisory.package && e.ids.includes(advisory.id) && isActive(e, now)
    );
    if (exception) allowed.push({ ...advisory, until: exception.until });
    else blocking.push(advisory);
  }
  return { ok: blocking.length === 0, blocking, allowed, error: null };
}

function runNpmAudit() {
  try {
    return execFileSync('npm', ['audit', '--omit=dev', '--json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      shell: process.platform === 'win32',
    });
  } catch (err) {
    // npm audit exits non-zero when it finds anything; the JSON report is still on stdout
    if (err && typeof err.stdout === 'string' && err.stdout.trim()) return err.stdout;
    throw err;
  }
}

function main() {
  let report;
  try {
    report = JSON.parse(runNpmAudit());
  } catch (err) {
    console.error(`npm audit could not run: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
  const result = evaluateAudit(report);
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  const line = (a) => `  ${a.id}  ${a.severity}  ${a.package}  ${a.title}`;
  if (result.allowed.length) {
    console.log(`Allowed until the date shown (documented exceptions in scripts/audit-prod.mjs):`);
    for (const a of result.allowed) console.log(`${line(a)}  (until ${a.until})`);
    if (process.env.GITHUB_ACTIONS) {
      const until = [...new Set(result.allowed.map((a) => a.until))].join(', ');
      console.log(`::warning title=npm audit exception::${result.allowed.length} advisories allowed until ${until}. See scripts/audit-prod.mjs.`);
    }
  }
  if (!result.ok) {
    console.error('High or critical advisories in production dependencies:');
    for (const a of result.blocking) console.error(line(a));
    process.exit(1);
  }
  console.log(`Production audit passed: no high or critical advisories outside the documented exceptions.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
