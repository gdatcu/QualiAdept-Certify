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

describe('stripCodeComments — YAML and .gitignore (M18)', () => {
  it("removes '#' comments in .yml files but keeps '#' inside quoted strings and values", () => {
    const code = 'name: CI # the name\n# full line\n      run: echo "a # b" # gone\n      name: George\'s run # gone\nkey: a#b';
    expect(stripCodeComments(code, 'playwright.yml')).toBe('name: CI\n\n      run: echo "a # b"\n      name: George\'s run\nkey: a#b');
  });

  it("keeps '/*' and '*/' globs in YAML (paths: '**/*.spec.ts')", () => {
    const code = "paths:\n  - '**/*.spec.ts'\n  - tests/**/*\n";
    expect(stripCodeComments(code, 'ci.yaml')).toBe(code);
  });

  it('keeps Windows line endings in YAML', () => {
    expect(stripCodeComments('a: 1 # c\r\nb: 2\r\n', 'x.yml')).toBe('a: 1\r\nb: 2\r\n');
  });

  it("in .gitignore only removes lines that start with '#', and keeps globs", () => {
    const code = '# comment\nnode_modules/\n**/*.log\n/test-results/**/\n  # not a comment\nfile#1';
    expect(stripCodeComments(code, '.gitignore')).toBe('\nnode_modules/\n**/*.log\n/test-results/**/\n  # not a comment\nfile#1');
  });
});

describe('stripCodeComments — Markdown (M20 README.md)', () => {
  it("removes only HTML comments and keeps '/*', '*/' and '//' as text", () => {
    const code = '# Titlu\n<!-- TODO 17 -->\nTeste: `tests/**/*.spec.ts` */ https://github.com/a/b\n<!--\nascuns\n-->gata';
    expect(stripCodeComments(code, 'README.md')).toBe('# Titlu\n\nTeste: `tests/**/*.spec.ts` */ https://github.com/a/b\ngata');
  });
});
