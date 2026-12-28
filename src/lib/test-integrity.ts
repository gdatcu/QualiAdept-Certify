import { stripCodeComments, type FeedbackItem } from '@/lib/static-evaluator';
import type { RunnerTestOutcome } from '@/lib/dynamic-runner';

/**
 * Test integrity for modules graded in real Chromium (M10+).
 *
 * The Stage 1 rules read the code as text, so required code that never runs (inside a function
 * nobody calls, after a bare `return`, or under `if (false)`) used to satisfy them while a single
 * trivial test passed in Chromium. Two checks close the simple versions of that trick:
 *   1. Stage 1: findInertTestCode() rejects such code in the test files the runner executes.
 *   2. Stage 2: buildMinimumTestsFeedback() requires as many passing tests as the module asks for.
 * Neither is a proof that the code is meaningful - code review stays part of grading.
 */

/** Passing Chromium tests each module requires (the rules ask for the same number of scenarios). */
export const MIN_PASSED_TESTS_BY_MODULE: Readonly<Record<number, number>> = {
  10: 3, // rule 9: minimum 3 tests
  11: 3, // rule 9: minimum 3 tests
  12: 5, // rule 10: minimum 5 tests
  14: 3, // rule 7: at least 3 data rows, one generated test per row
  15: 4, // the setup step + signed-in account, logout and no-session tests
  16: 4, // error, modified response, POST and delete (the delete test may also check the mocked list)
  17: 2, // the step-by-step add test and the flaky test
  19: 3, // rules 16-17: two @smoke tests (list, add) and one @regression test (delete)
  20: 4, // rules 10-13: the list, the add in steps, the delete and the failed delete
};

const TEST_FILE = /\.(?:spec|test|setup)\.[cm]?[jt]sx?$/;

const FUNCTION_DECLARATION = /\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g;
const ARROW_DECLARATION =
  /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;\n]+)?=\s*(?:async\s+)?(?:function\b|(?:\((?:[^()]|\([^()]*\))*\)|[A-Za-z_$][\w$]*)\s*(?::[^=;{]+)?=>)/g;
const BARE_RETURN = /\breturn\s*(?:;|(?=\}))|\breturn[ \t]*\r?\n/;
const DEAD_BRANCH = /\b(?:if|while)\s*\(\s*(?:false|0|null|undefined|NaN|''|""|!\s*(?:true|1))\s*\)/;
const QUOTED_STRING = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g;

export type InertCodeKind = 'uncalled-function' | 'bare-return' | 'dead-branch';

export interface InertCodeFinding {
  file: string;
  kind: InertCodeKind;
  name?: string;
}

/** Test files the runner executes: specs and setup files (playwright.config.ts never runs). */
export function isExecutedTestFile(fileName: string): boolean {
  return TEST_FILE.test(fileName) && fileName !== 'playwright.config.ts';
}

const escapeName = (name: string) => name.replace(/[$]/g, '\\$');

/** Finds code in the executed test files that can never run. Comments are ignored. */
export function findInertTestCode(files: Record<string, string>): InertCodeFinding[] {
  const findings: InertCodeFinding[] = [];
  for (const [file, raw] of Object.entries(files)) {
    if (!isExecutedTestFile(file) || typeof raw !== 'string') continue;
    const code = stripCodeComments(raw, file.replace(/\.[cm]?[jt]sx?$/, '.ts'));
    // Names mentioned only inside '...' or "..." do not count as a use (template literals do, for ${...})
    const usage = code.replace(QUOTED_STRING, "''");

    const names = new Set<string>();
    for (const re of [FUNCTION_DECLARATION, ARROW_DECLARATION]) {
      re.lastIndex = 0;
      for (const m of usage.matchAll(re)) names.add(m[1]);
    }
    for (const name of names) {
      const uses = usage.match(new RegExp(`(?<![\\w$])${escapeName(name)}(?![\\w$])`, 'g')) || [];
      if (uses.length <= 1) findings.push({ file, kind: 'uncalled-function', name });
    }
    if (BARE_RETURN.test(usage)) findings.push({ file, kind: 'bare-return' });
    if (DEAD_BRANCH.test(usage)) findings.push({ file, kind: 'dead-branch' });
  }
  return findings;
}

/** Stage 1 feedback: one failed check per test file with code that can never run. Empty when clean. */
export function buildInertCodeChecks(
  files: Record<string, string>,
  { locale = 'ro', targetFileFilter = null }: { locale?: string; targetFileFilter?: string | null } = {}
): FeedbackItem[] {
  const isEn = locale.toLowerCase() === 'en';
  const byFile = new Map<string, InertCodeFinding[]>();
  for (const f of findInertTestCode(files)) {
    if (targetFileFilter && f.file !== targetFileFilter) continue;
    byFile.set(f.file, [...(byFile.get(f.file) || []), f]);
  }
  return [...byFile.entries()].map(([file, list]) => {
    const parts = list.map((f) => {
      if (f.kind === 'uncalled-function') {
        return isEn
          ? `the function “${f.name}” is never called, so its code never runs in Chromium – call it from a test or move the code into the test`
          : `funcția „${f.name}” nu este apelată nicăieri, deci codul din ea nu rulează în Chromium – apeleaz-o dintr-un test sau mută codul în test`;
      }
      if (f.kind === 'bare-return') {
        return isEn
          ? 'a “return” without a value stops the test before the steps after it – remove it'
          : 'un „return” fără valoare oprește testul înainte de pașii de după el – elimină-l';
      }
      return isEn
        ? 'a condition that is never true (e.g. if (false)) hides code that never runs – remove the condition'
        : 'o condiție care nu e adevărată niciodată (ex. if (false)) ascunde cod care nu rulează – elimină condiția';
    });
    return {
      check: isEn ? '[Integrity] All test code runs' : '[Integritate] Tot codul din teste rulează',
      passed: false,
      message: (isEn ? 'Code that never runs: ' : 'Cod care nu rulează: ') + parts.join('; ') + '.',
      file,
    };
  });
}

/**
 * Stage 2 feedback: a failed check when fewer tests passed in Chromium than the module requires.
 * Empty when the module has no minimum, when the minimum is met, or when no test ran at all
 * (buildDynamicFeedbackItems already reports that case).
 */
export function buildMinimumTestsFeedback(
  moduleNum: number,
  tests: RunnerTestOutcome[],
  { locale = 'ro', fileName }: { locale?: string; fileName?: string } = {}
): FeedbackItem[] {
  const minimum = MIN_PASSED_TESTS_BY_MODULE[moduleNum];
  if (!minimum || !Array.isArray(tests) || tests.length === 0) return [];
  const passed = tests.filter((t) => t && t.passed).length;
  if (passed >= minimum) return [];
  const isEn = locale.toLowerCase() === 'en';
  return [
    {
      check: isEn ? '[Playwright E2E] Minimum number of passing tests' : '[Playwright E2E] Numărul minim de teste trecute',
      passed: false,
      message: isEn
        ? `${passed} of the ${minimum} required tests passed in Chromium. Write a separate test for every scenario in the requirements, so each one really runs.`
        : `Au trecut ${passed} din cele ${minimum} teste cerute în Chromium. Scrie câte un test separat pentru fiecare scenariu din cerințe, ca fiecare să ruleze cu adevărat.`,
      ...(fileName ? { file: fileName } : {}),
    },
  ];
}
