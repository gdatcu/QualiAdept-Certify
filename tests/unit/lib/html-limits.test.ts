import { describe, it, expect } from 'vitest';
import * as cheerio from 'cheerio';
import {
  evaluateStaticRules,
  htmlNestingDepth,
  parseSubmissionFiles,
  MAX_HTML_DEPTH,
  MAX_STATIC_PAYLOAD_CHARS,
} from '@/lib/static-evaluator';

const RULES = JSON.stringify([
  { name: 'Main exists', check: 'exists', selector: 'main' },
  { name: 'List items in main', check: 'exists', selector: 'main ul > li' },
  { name: 'Not a paragraph', check: 'exists', selector: 'li:not(p)' },
]);

const page = (inner: string) =>
  `<!DOCTYPE html><html lang="ro"><head><title>Task Tracker</title></head><body><main><ul><li>a</li></ul>${inner}</main></body></html>`;

const evaluate = (html: string, locale = 'ro') =>
  evaluateStaticRules({ validationRulesJson: RULES, parsedFiles: parseSubmissionFiles({ htmlCode: html }), locale });

describe('static evaluator: HTML nesting and size limits', () => {
  it('measures nesting from the document root', () => {
    const $ = cheerio.load('<div><section><p><span>x</span></p></section></div>');
    // document > html > body > div > section > p > span > text
    expect(htmlNestingDepth($.root()[0])).toBe(7);
    expect(htmlNestingDepth(null)).toBe(0);
  });

  it('grades a normal page, and one nested well beyond real homework (100 levels), as usual', () => {
    for (const html of [page(''), page('<div>'.repeat(100) + 'x' + '</div>'.repeat(100))]) {
      const r = evaluate(html);
      expect(r.status).toBe('pass');
      expect(r.checks).toHaveLength(3);
    }
  });

  it('rejects HTML nested past MAX_HTML_DEPTH with one failed check, in both languages', () => {
    const deep = page('<div>'.repeat(MAX_HTML_DEPTH) + 'x' + '</div>'.repeat(MAX_HTML_DEPTH));
    const ro = evaluate(deep);
    expect(ro).toMatchObject({ status: 'fail', dbStatus: 'FAIL', score: 0, isPass: false });
    expect(ro.checks).toHaveLength(1);
    expect(ro.checks[0]).toMatchObject({ check: '[Integritate] Adâncimea HTML-ului', passed: false });
    expect(evaluate(deep, 'en').checks[0].check).toBe('[Integrity] HTML nesting depth');
  });

  it('handles the worst inputs that fit in the size limit quickly (deep, unclosed, wide)', () => {
    const n = (unit: string) => Math.floor(MAX_STATIC_PAYLOAD_CHARS / unit.length) - 20;
    const inputs = {
      deepClosed: '<div>'.repeat(n('<div></div>')) + '</div>'.repeat(n('<div></div>')),
      deepUnclosed: '<span>'.repeat(n('<span>')),
      wide: page('<ul>' + '<li>t</li>'.repeat(n('<li>t</li>')) + '</ul>'),
    };
    for (const [name, html] of Object.entries(inputs)) {
      expect(html.length).toBeLessThanOrEqual(MAX_STATIC_PAYLOAD_CHARS);
      const t0 = performance.now();
      const r = evaluate(html);
      const ms = performance.now() - t0;
      console.log(`${name}: ${html.length} chars, ${Math.round(ms)} ms, ${r.status}`);
      expect(ms, name).toBeLessThan(3000);
    }
  });
});
