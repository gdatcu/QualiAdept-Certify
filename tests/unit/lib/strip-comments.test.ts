import { describe, it, expect } from 'vitest';
import { stripCodeComments } from '@/lib/static-evaluator';

describe('stripCodeComments — string-aware for .ts/.js', () => {
  it('removes line and block comments', () => {
    const code = 'const a = 1; // note\n/* block\n comment */const b = 2;';
    expect(stripCodeComments(code, 'x.ts')).toBe('const a = 1; \nconst b = 2;');
  });

  it("keeps '/*' and '*/' that live inside strings (route globs)", () => {
    const code = "await page.route('**/todos/*', h);\nconst x = 1;\nawait page.route('**/todos?_limit=5', h);";
    expect(stripCodeComments(code, 'spec.ts')).toBe(code);
  });

  it("keeps URLs and '//' inside strings and template literals", () => {
    const code = "page.goto('https://tasktracker.qualiadept.eu/');\nconst t = `a//b ${1}`; // gone";
    expect(stripCodeComments(code, 'spec.ts')).toBe("page.goto('https://tasktracker.qualiadept.eu/');\nconst t = `a//b ${1}`; ");
  });

  it('does not treat apostrophes inside comments as strings', () => {
    const code = "// don't stop here\nconst ok = true; /* it's fine */";
    expect(stripCodeComments(code, 'a.js')).toBe('\nconst ok = true; ');
  });
});
