import { describe, it, expect } from 'vitest';
import {
  findInertTestCode,
  buildInertCodeChecks,
  buildMinimumTestsFeedback,
  MIN_PASSED_TESTS_BY_MODULE,
} from '@/lib/test-integrity';

const head = "import { test, expect } from '@playwright/test';\n";
const trivial = "test('banal', async ({ page }) => {\n  await page.goto('/');\n  await expect(page).toHaveTitle(/Task/);\n});\n";

describe('findInertTestCode — code that can never run', () => {
  it('flags a function declaration nobody calls', () => {
    const code = head + trivial + "async function neapelata(page) {\n  await page.route('**/todos', (r) => r.fulfill({ status: 500 }));\n}\n";
    expect(findInertTestCode({ 'a.spec.ts': code })).toEqual([{ file: 'a.spec.ts', kind: 'uncalled-function', name: 'neapelata' }]);
  });

  it('flags an arrow function nobody calls', () => {
    const code = head + "const cod = async (page: unknown) => { void page; };\n" + trivial;
    expect(findInertTestCode({ 'a.spec.ts': code }).map((f) => f.name)).toEqual(['cod']);
  });

  it('accepts helpers that are called or passed as handlers', () => {
    const code = head + "const LISTA = '**/todos?_limit=5';\nconst eroare = async (route: { fulfill: (o: object) => Promise<void> }) => {\n  await route.fulfill({ status: 500 });\n};\nfunction titlu(n: number) { return `Task ${n}`; }\n" +
      "test(titlu(1), async ({ page }) => {\n  await page.route(LISTA, eroare);\n  await page.goto('/');\n});\n";
    expect(findInertTestCode({ 'a.spec.ts': code })).toEqual([]);
  });

  it('does not count a name mentioned only inside a string as a call', () => {
    const code = head + "function ascuns() {}\ntest('ascuns()', async ({ page }) => { await page.goto('/'); });\n";
    expect(findInertTestCode({ 'a.spec.ts': code }).map((f) => f.kind)).toEqual(['uncalled-function']);
  });

  it('flags a bare return and a condition that is never true, but not a returned value', () => {
    expect(findInertTestCode({ 'a.spec.ts': head + "test('x', async ({ page }) => {\n  return;\n  await page.goto('/');\n});\n" }).map((f) => f.kind)).toEqual(['bare-return']);
    expect(findInertTestCode({ 'a.spec.ts': head + "test('x', async ({ page }) => {\n  if (false) {\n    await page.goto('/');\n  }\n});\n" }).map((f) => f.kind)).toEqual(['dead-branch']);
    expect(findInertTestCode({ 'a.spec.ts': head + "test('x', async ({ page }) => {\n  await page.route('**/a', (route) => { return route.fulfill({ status: 200 }); });\n});\n" })).toEqual([]);
  });

  it('ignores comments, helper files and playwright.config.ts', () => {
    expect(findInertTestCode({ 'a.spec.ts': head + '// function veche() { return; } if (false)\n' + trivial })).toEqual([]);
    expect(findInertTestCode({ 'TaskTrackerPage.ts': 'export class P { unused() { return; } }\n', 'playwright.config.ts': 'function x() {}\n' })).toEqual([]);
    expect(findInertTestCode({ 'auth.setup.ts': 'function x() {}\n' }).map((f) => f.name)).toEqual(['x']);
  });

  it('builds one failed Stage 1 check per file, in the right language and only for the checked file', () => {
    const files = { 'a.spec.ts': head + trivial + 'function f() {}\n', 'b.spec.ts': head + trivial };
    const ro = buildInertCodeChecks(files);
    expect(ro).toHaveLength(1);
    expect(ro[0]).toMatchObject({ passed: false, file: 'a.spec.ts' });
    expect(ro[0].message).toContain('„f”');
    expect(buildInertCodeChecks(files, { locale: 'en' })[0].message).toContain('never called');
    expect(buildInertCodeChecks(files, { targetFileFilter: 'b.spec.ts' })).toEqual([]);
  });
});

describe('buildMinimumTestsFeedback — passing tests a module requires', () => {
  const ok = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `t${i}`, passed: true }));

  it('has a minimum for every module graded in Chromium', () => {
    expect(Object.keys(MIN_PASSED_TESTS_BY_MODULE).map(Number)).toEqual([10, 11, 12, 14, 15, 16, 17, 19, 20]);
  });

  it('fails when fewer tests passed than the module requires', () => {
    const fb = buildMinimumTestsFeedback(16, ok(1), { fileName: 'task-tracker-mocking.spec.ts' });
    expect(fb).toHaveLength(1);
    expect(fb[0]).toMatchObject({ passed: false, file: 'task-tracker-mocking.spec.ts' });
    expect(fb[0].message).toContain('1 din cele 4');
    expect(buildMinimumTestsFeedback(19, ok(2))[0].message).toContain('2 din cele 3');
    expect(buildMinimumTestsFeedback(20, ok(3))[0].message).toContain('3 din cele 4');
    expect(buildMinimumTestsFeedback(12, [...ok(4), { title: 'x', passed: false }], { locale: 'en' })[0].message).toContain('4 of the 5');
  });

  it('adds nothing when the minimum is met, for other modules, or when no test ran', () => {
    expect(buildMinimumTestsFeedback(10, ok(3))).toEqual([]);
    expect(buildMinimumTestsFeedback(17, ok(2))).toEqual([]);
    expect(buildMinimumTestsFeedback(19, ok(3))).toEqual([]);
    expect(buildMinimumTestsFeedback(20, ok(4))).toEqual([]);
    expect(buildMinimumTestsFeedback(18, ok(1))).toEqual([]);
    expect(buildMinimumTestsFeedback(16, [])).toEqual([]);
  });
});
