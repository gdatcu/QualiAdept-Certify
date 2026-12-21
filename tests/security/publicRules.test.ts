import { describe, it, expect } from 'vitest';
import { toPublicRules } from '@/lib/public-rules';

describe('Layer 4 — Grading rules sent to the browser contain no answer key', () => {
  const rules = JSON.stringify([
    {
      file: 'index.html',
      name: '[index.html] Conectare style.css',
      name_en: '[index.html] Link style.css',
      selector: "head link[rel='stylesheet']",
      check: 'attributeRegex',
      attrName: 'href',
      pattern: '^(?:\\.\\/)?style\\.css$',
      message: 'Cerința 1 eșuată',
      message_en: 'Requirement 1 failed',
      successMessage: 'OK',
      diagnostics: [{ pattern: 'secret-regex', message: 'Diag RO', message_en: 'Diag EN' }],
    },
    { type: 'tag', value: 'main', message: 'Tag-ul <main> este prezent.' },
    'not-an-object',
  ]);

  it('keeps only display fields and preserves rule order and count', () => {
    const out = JSON.parse(toPublicRules(rules) as string);
    expect(out).toHaveLength(3);
    expect(out[0]).toEqual({
      file: 'index.html',
      name: '[index.html] Conectare style.css',
      name_en: '[index.html] Link style.css',
      message: 'Cerința 1 eșuată',
      message_en: 'Requirement 1 failed',
      successMessage: 'OK',
      diagnostics: [{ message: 'Diag RO', message_en: 'Diag EN' }],
    });
    expect(out[1]).toEqual({ message: 'Tag-ul <main> este prezent.' });
    expect(out[2]).toEqual({});
  });

  it('never leaks selectors, patterns, attribute names, check types or expected values', () => {
    const out = toPublicRules(rules) as string;
    for (const leaked of ['selector', 'pattern', 'attrName', 'attributeRegex', 'secret-regex', '"value"', '"type"', 'stylesheet']) {
      expect(out).not.toContain(leaked);
    }
  });

  it('returns null for empty, invalid or non-array rules', () => {
    expect(toPublicRules(null)).toBeNull();
    expect(toPublicRules('')).toBeNull();
    expect(toPublicRules('{not json')).toBeNull();
    expect(toPublicRules(JSON.stringify({ jobs: ['secret'] }))).toBeNull();
  });
});