import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
const pipeline = read('.github/workflows/release-pipeline.yml');

// GitHub check names = job names. The main ruleset requires the two test jobs, and Vercel's
// Deployment Checks hold production until the release gate passes. Renaming a job would make
// merges or production promotions wait for a check that never comes.
const UNIT_JOB = 'Layers 1, 2 & 4 — Unit, Integration, Static Security & Build';
const E2E_JOB = 'Layers 3 & 4 — Playwright E2E, WCAG AA A11y & Runtime Security';
const GATE_JOB = 'Strictly-Gated Release Gate';

function stepIndex(name: string): number {
  const i = pipeline.indexOf(`- name: ${name}`);
  expect(i, name).toBeGreaterThan(-1);
  return i;
}

describe('release pipeline (check names, gate, E2E job order)', () => {
  it('keeps the check names the ruleset and Vercel Deployment Checks refer to', () => {
    for (const name of [UNIT_JOB, E2E_JOB, GATE_JOB]) {
      expect(pipeline).toContain(`    name: ${name}\n`);
    }
  });

  it('the release gate needs both test jobs and runs only for pushes to main', () => {
    expect(pipeline).toContain('needs: [unit-integration-security, playwright-e2e-a11y-security]');
    expect(pipeline).toContain("if: github.ref == 'refs/heads/main' && github.event_name != 'pull_request'");
  });

  it('never deploys from the pipeline: Vercel builds from Git and waits for the gate', () => {
    expect(pipeline).not.toMatch(/vercel\s+--prod|VERCEL_TOKEN/);
  });

  it('waits for the background Playwright install, and checks its exit code, before the E2E run', () => {
    const start = stepIndex('Start the Playwright Chromium install (background)');
    const wait = stepIndex('Wait for the Playwright Chromium install');
    const run = stepIndex('Run Playwright E2E, Accessibility & Runtime Security (Desktop + Mobile)');
    const e2eBuild = pipeline.indexOf('- name: Build Next.js production bundle', start);
    expect(e2eBuild, 'the E2E build runs after the install started').toBeGreaterThan(start);
    expect(e2eBuild).toBeLessThan(wait);
    expect(start).toBeLessThan(wait);
    expect(wait).toBeLessThan(run);
    expect(pipeline).toContain('exit "$(cat "$RUNNER_TEMP/pw-install.exit")"');
    // set -e is inherited by the subshell: a failed install must still write its exit code.
    expect(pipeline).toContain('|| rc=$?; echo "$rc" > "$RUNNER_TEMP/pw-install.exit"');
  });

  it('restores the apt packages of the Playwright install before the install starts', () => {
    const folder = stepIndex('Keep the apt downloads in a cacheable folder');
    const cache = stepIndex('Cache the apt packages of the Playwright install');
    const start = stepIndex('Start the Playwright Chromium install (background)');
    expect(folder).toBeLessThan(cache);
    expect(cache).toBeLessThan(start);
    expect(pipeline).toContain('Dir::Cache::Archives "%s/apt-archives/";');
    expect(pipeline).toContain('path: ~/apt-archives/*.deb');
    expect(pipeline).toContain('echo "image-version=$ImageVersion" >> "$GITHUB_OUTPUT"');
  });

  it('runs Playwright with 2 workers in CI', () => {
    expect(read('playwright.config.ts')).toContain('workers: process.env.CI ? 2 : undefined,');
  });
});
