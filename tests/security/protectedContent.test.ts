import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const manifest = JSON.parse(read('protected/manifest.json')) as { files: string[] };
const gitignore = read('.gitignore').split(/\r?\n/).map((line) => line.trim());
const bundle = read('protected/content.enc');

describe('Layer 4 — Grading rules and reference solutions stay encrypted in the public repo', () => {
  it('protects the grading rules and every test that contains rules or reference solutions', () => {
    expect(manifest.files).toContain('prisma/seed.ts');
    expect(manifest.files).toContain('tests/integration/api/static-validate-api.test.ts');
    expect(manifest.files.length).toBeGreaterThanOrEqual(13);
  });

  it('git-ignores every protected plain file so it cannot be committed by accident', () => {
    for (const file of manifest.files) {
      expect(gitignore).toContain(`/${file}`);
    }
  });

  it('commits only an encrypted bundle with no readable rules or solutions', () => {
    expect(bundle).toMatch(/^qualiadept-protected-v1\r?\n/);
    for (const marker of ['moduleNumber', 'validationRules', 'selector', 'DOCTYPE', 'data-testid', 'attributeRegex']) {
      expect(bundle).not.toContain(marker);
    }
  });

  it('decrypts the pipeline only from the CURRICULUM_KEY secret', () => {
    const pipeline = read('.github/workflows/release-pipeline.yml');
    expect(pipeline.match(/npm run protected:decrypt/g)?.length).toBe(2);
    expect(pipeline).toContain('CURRICULUM_KEY: ${{ secrets.CURRICULUM_KEY }}');
    expect(read('.github/workflows/sync-curriculum.yml')).toContain('npm run protected:decrypt');
  });
});
