import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Layer 1 — Data Integrity: Curriculum Seed Definitions', () => {
  const seedPath = path.resolve(process.cwd(), 'prisma/seed.ts');
  const seedContent = fs.readFileSync(seedPath, 'utf8');

  it('contains no UTF-8 mojibake or replacement characters', () => {
    expect(seedContent).not.toMatch(/\uFFFD|Ã[ƒ„‚¢®¯°±²³´µ¶·¸¹º»¼½¾¿]|Å[žŸ¢£]/);
    expect(seedContent).toMatch(/[ăâîșțĂÂÎȘȚ]/);
  });

  it('defines sequential curriculum modules starting at 0 with valid validationType enums', () => {
    const moduleNumbers = [...seedContent.matchAll(/moduleNumber:\s*(\d+)/g)].map((m) =>
      Number(m[1])
    );
    expect(moduleNumbers.length).toBeGreaterThanOrEqual(10);

    // Ensure no duplicate module numbers
    expect(new Set(moduleNumbers).size).toBe(moduleNumbers.length);

    // Ensure Module 0 (Sandbox) and Module 1..10 are present
    for (let m = 0; m <= 10; m++) {
      expect(moduleNumbers).toContain(m);
    }

    // Every validationType must strictly be STATIC or DYNAMIC
    const validationTypes = [...seedContent.matchAll(/validationType:\s*['"]([A-Z]+)['"]/g)].map(
      (m) => m[1]
    );
    expect(validationTypes.length).toBeGreaterThanOrEqual(10);
    for (const vt of validationTypes) {
      expect(['STATIC', 'DYNAMIC']).toContain(vt);
    }
  });
});
