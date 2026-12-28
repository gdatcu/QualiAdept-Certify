import { describe, it, expect } from 'vitest';
import { checkUnsafeRunnerPatterns, runnerSafetyCheckCode, RUNNER_IGNORED_FILES } from '@/lib/dynamic-runner';

describe('Runner safety gate — which files are checked', () => {
  const spec = "import { test, expect } from '@playwright/test';\ntest('x', async ({ page }) => { await page.goto('/'); });\n";
  const config = "import { defineConfig } from '@playwright/test';\nexport default defineConfig({ retries: process.env.CI ? 2 : 0 });\n";

  it('skips playwright.config.ts, which the runner never executes (M17)', () => {
    expect(RUNNER_IGNORED_FILES.has('playwright.config.ts')).toBe(true);
    const code = runnerSafetyCheckCode({ 'a.spec.ts': spec, 'playwright.config.ts': config }, 'a.spec.ts', spec);
    expect(checkUnsafeRunnerPatterns(code)).toEqual([]);
  });

  it('skips playwright.yml, the M19 workflow the runner never writes or runs', () => {
    expect(RUNNER_IGNORED_FILES.has('playwright.yml')).toBe(true);
    const workflow = 'name: CI\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo "process.env is fine in YAML"\n';
    const code = runnerSafetyCheckCode({ 'a.spec.ts': spec, 'playwright.yml': workflow }, 'a.spec.ts', spec);
    expect(checkUnsafeRunnerPatterns(code)).toEqual([]);
  });

  it('skips README.md, the M20 project page the runner never writes', () => {
    expect(RUNNER_IGNORED_FILES.has('README.md')).toBe(true);
    const readme = '# Proiect\n\nPe CI rulează cu `process.env.CI` setat de GitHub Actions.\n';
    const code = runnerSafetyCheckCode({ 'a.spec.ts': spec, 'README.md': readme }, 'a.spec.ts', spec);
    expect(checkUnsafeRunnerPatterns(code)).toEqual([]);
  });

  it('still checks helper files the runner writes (M14)', () => {
    const helper = 'export const k = process.env.SECRET;\n';
    const code = runnerSafetyCheckCode({ 'a.spec.ts': spec, 'fixtures.ts': helper }, 'a.spec.ts', spec);
    expect(checkUnsafeRunnerPatterns(code)).toContain('process.env');
  });

  it('always checks the primary code, even when it falls back to the config file', () => {
    const code = runnerSafetyCheckCode({ 'playwright.config.ts': config }, 'task-tracker-debug.spec.ts', config);
    expect(checkUnsafeRunnerPatterns(code)).toContain('process.env');
  });
});
