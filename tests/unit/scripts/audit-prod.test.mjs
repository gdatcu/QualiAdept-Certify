import { describe, it, expect } from 'vitest';
import { evaluateAudit, EXCEPTIONS } from '../../../scripts/audit-prod.mjs';

const advisory = (name, id, severity = 'high') => ({
  source: 1,
  name,
  title: `${name} issue`,
  url: `https://github.com/advisories/${id}`,
  severity,
  range: '<=4.0.2',
});

const report = (vulnerabilities) => ({ auditReportVersion: 2, vulnerabilities, metadata: {} });

const domutilsReport = report({
  domutils: { name: 'domutils', severity: 'high', via: [advisory('domutils', 'GHSA-42h4-gpjh-8xhf'), advisory('domutils', 'GHSA-qx47-vpjg-465w', 'moderate')] },
  cheerio: { name: 'cheerio', severity: 'high', via: ['domutils', 'htmlparser2'] },
  'css-what': { name: 'css-what', severity: 'moderate', via: [advisory('css-what', 'GHSA-4x64-245j-54h4', 'moderate')] },
});

const BEFORE = new Date('2026-12-23T18:00:00Z');
const LAST_DAY = new Date('2027-01-31T23:00:00Z');
const AFTER = new Date('2027-02-01T00:00:01Z');

describe('scripts/audit-prod.mjs', () => {
  it('allows the documented domutils advisories until the expiry date', () => {
    for (const now of [BEFORE, LAST_DAY]) {
      const r = evaluateAudit(domutilsReport, now);
      expect(r.ok).toBe(true);
      expect(r.blocking).toEqual([]);
      expect(r.allowed.map((a) => a.id)).toEqual(['GHSA-42h4-gpjh-8xhf']);
    }
  });

  it('fails again once the exception has expired', () => {
    const r = evaluateAudit(domutilsReport, AFTER);
    expect(r.ok).toBe(false);
    expect(r.blocking.map((a) => a.id)).toEqual(['GHSA-42h4-gpjh-8xhf']);
  });

  it('fails on a high advisory in any other package', () => {
    const r = evaluateAudit(report({ ...domutilsReport.vulnerabilities, next: { name: 'next', severity: 'critical', via: [advisory('next', 'GHSA-aaaa-bbbb-cccc', 'critical')] } }), BEFORE);
    expect(r.ok).toBe(false);
    expect(r.blocking.map((a) => a.package)).toEqual(['next']);
  });

  it('fails on a new domutils advisory that is not listed', () => {
    const r = evaluateAudit(report({ domutils: { name: 'domutils', severity: 'high', via: [advisory('domutils', 'GHSA-zzzz-yyyy-xxxx')] } }), BEFORE);
    expect(r.ok).toBe(false);
  });

  it('does not let a listed id excuse a different package', () => {
    const r = evaluateAudit(report({ other: { name: 'other', severity: 'high', via: [advisory('other', 'GHSA-42h4-gpjh-8xhf')] } }), BEFORE);
    expect(r.ok).toBe(false);
  });

  it('ignores moderate and low advisories, like --audit-level=high', () => {
    const r = evaluateAudit(report({ 'css-what': domutilsReport.vulnerabilities['css-what'] }), AFTER);
    expect(r).toMatchObject({ ok: true, blocking: [], allowed: [] });
  });

  it('fails when npm audit itself fails or returns no report', () => {
    expect(evaluateAudit({ error: { code: 'ENOTFOUND', summary: 'network' } }).ok).toBe(false);
    expect(evaluateAudit(null).ok).toBe(false);
    expect(evaluateAudit({}).ok).toBe(false);
  });

  it('every exception has a package, a reason, ids and a date no more than 90 days after it was written', () => {
    for (const e of EXCEPTIONS) {
      expect(e.package).toBeTruthy();
      expect(e.reason.length).toBeGreaterThan(40);
      expect(e.ids.length).toBeGreaterThan(0);
      for (const id of e.ids) expect(id).toMatch(/^GHSA(-[0-9a-z]{4}){3}$/);
      expect(Date.parse(`${e.until}T23:59:59Z`)).toBeLessThan(Date.parse('2027-03-23T00:00:00Z'));
    }
  });
});
