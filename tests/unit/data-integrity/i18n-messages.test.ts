import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MESSAGES_DIR = path.resolve(process.cwd(), 'src/messages');

function flattenObject(
  obj: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, flattenObject(value as Record<string, unknown>, fullKey));
    } else {
      result[fullKey] = String(value ?? '');
    }
  }
  return result;
}

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('Layer 1 — Data Integrity: i18n JSON Datasets (en.json & ro.json)', () => {
  const enRaw = fs.readFileSync(path.join(MESSAGES_DIR, 'en.json'), 'utf8');
  const roRaw = fs.readFileSync(path.join(MESSAGES_DIR, 'ro.json'), 'utf8');

  const enJson = JSON.parse(enRaw) as Record<string, unknown>;
  const roJson = JSON.parse(roRaw) as Record<string, unknown>;
  const enFlat = flattenObject(enJson);
  const roFlat = flattenObject(roJson);

  it('parses both locale files as non-empty JSON objects', () => {
    expect(Object.keys(enFlat).length).toBeGreaterThan(100);
    expect(Object.keys(roFlat).length).toBeGreaterThan(100);
  });

  it('maintains 100% recursive key parity between en.json and ro.json', () => {
    const enKeys = Object.keys(enFlat).sort();
    const roKeys = Object.keys(roFlat).sort();
    const missingInRo = enKeys.filter((k) => !(k in roFlat));
    const missingInEn = roKeys.filter((k) => !(k in enFlat));

    expect(missingInRo, `Missing keys in ro.json: ${missingInRo.join(', ')}`).toEqual([]);
    expect(missingInEn, `Missing keys in en.json: ${missingInEn.join(', ')}`).toEqual([]);
  });

  it('contains zero empty or whitespace-only translation values', () => {
    const emptyEn = Object.entries(enFlat)
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);
    const emptyRo = Object.entries(roFlat)
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);

    expect(emptyEn).toEqual([]);
    expect(emptyRo).toEqual([]);
  });

  it('preserves matching interpolation placeholders across EN and RO', () => {
    const mismatches: string[] = [];
    for (const key of Object.keys(enFlat)) {
      const enVars = extractPlaceholders(enFlat[key]);
      const roVars = extractPlaceholders(roFlat[key] ?? '');
      if (JSON.stringify(enVars) !== JSON.stringify(roVars)) {
        mismatches.push(`${key}: EN=${JSON.stringify(enVars)} vs RO=${JSON.stringify(roVars)}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('enforces valid UTF-8 encoding with proper Romanian diacritics and zero mojibake', () => {
    const mojibakePattern = /\uFFFD|Ã[ƒ„‚¢®¯°±²³´µ¶·¸¹º»¼½¾¿]|Å[žŸ¢£]/;
    expect(enRaw).not.toMatch(mojibakePattern);
    expect(roRaw).not.toMatch(mojibakePattern);

    // Confirm genuine Romanian diacritics are present in ro.json
    expect(roRaw).toMatch(/[ăâîșțĂÂÎȘȚ]/);
  });
});
