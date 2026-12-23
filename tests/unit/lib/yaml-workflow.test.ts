import { describe, it, expect } from 'vitest';
import { checkWorkflowYaml, evaluateStaticRules, parseSubmissionFiles } from '@/lib/static-evaluator';

const KEYS = ['name', 'on', 'jobs'];
const ok = 'name: CI\non:\n  push:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v7\n      - run: npm ci\n';

describe('checkWorkflowYaml — the yamlWorkflow rule (M18)', () => {
  it('accepts a small valid workflow, with LF or CRLF line endings', () => {
    expect(checkWorkflowYaml(ok, KEYS).ok).toBe(true);
    expect(checkWorkflowYaml(ok.replace(/\n/g, '\r\n'), KEYS).ok).toBe(true);
  });

  it('keeps "on" as a key (YAML 1.2), not the boolean true', () => {
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - run: a\n', KEYS).ok).toBe(true);
  });

  it('reports empty files, tabs and parse errors with the line', () => {
    expect(checkWorkflowYaml('   \n', KEYS).message).toContain('gol');
    expect(checkWorkflowYaml(ok.replace('    runs-on', '\truns-on'), KEYS).message).toContain('Linia 6');
    const bad = checkWorkflowYaml(ok.replace('    steps:', '     steps:'), KEYS);
    expect(bad.ok).toBe(false);
    expect(bad.message).toMatch(/Linia \d+, coloana \d+/);
    expect(bad.message_en).toMatch(/Line \d+, column \d+/);
  });

  it('explains a "!" expression written without ${{ }}', () => {
    const r = checkWorkflowYaml(ok.replace('      - run: npm ci', '      - run: npm ci\n        if: !cancelled()'), KEYS);
    expect(r.ok).toBe(false);
    expect(r.message_en).toContain('${{ !cancelled() }}');
  });

  it('checks the top-level keys, the name, the jobs and the steps', () => {
    expect(checkWorkflowYaml(ok.replace('name: CI\n', ''), KEYS).message).toContain('name:');
    expect(checkWorkflowYaml(ok.replace('name: CI', 'name:'), KEYS).ok).toBe(false);
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  test:\n  runs-on: ubuntu-latest\n', KEYS).message).toContain('test');
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  t:\n    steps:\n      - run: a\n', KEYS).message).toContain('runs-on');
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  t:\n    runs-on: x\n    steps:\n      run: a\n', KEYS).message).toContain('„- ”');
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  t:\n    runs-on: x\n    steps:\n      - name: only a name\n', KEYS).message).toContain('pasul 1');
    expect(checkWorkflowYaml('name: x\non: push\njobs:\n  call:\n    uses: ./.github/workflows/other.yml\n', KEYS).ok).toBe(true);
    expect(checkWorkflowYaml('- a\n- b\n', KEYS).ok).toBe(false);
  });

  it('rejects duplicated keys', () => {
    expect(checkWorkflowYaml(ok.replace('    steps:', '    runs-on: ubuntu-22.04\n    steps:'), KEYS).ok).toBe(false);
  });

  it('runs as a rule inside evaluateStaticRules, in both languages', () => {
    const rules = JSON.stringify([{ file: 'ci.yml', name: 'YAML', name_en: 'YAML', check: 'yamlWorkflow', requiredKeys: KEYS }]);
    const pass = evaluateStaticRules({ validationRulesJson: rules, parsedFiles: parseSubmissionFiles({ files: { 'ci.yml': ok } }) });
    expect(pass.score).toBe(100);
    const fail = evaluateStaticRules({ validationRulesJson: rules, parsedFiles: parseSubmissionFiles({ files: { 'ci.yml': 'name: x' } }), locale: 'en' });
    expect(fail.checks[0].passed).toBe(false);
    expect(fail.checks[0].message).toContain('Missing at the top level');
  });

  it('stays fast on large hostile input', () => {
    const t0 = Date.now();
    checkWorkflowYaml('a: &x [' + '*x, '.repeat(20000) + '1]\n', KEYS);
    checkWorkflowYaml(('k' + 'e'.repeat(50) + ': v\n').repeat(1800), KEYS);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
