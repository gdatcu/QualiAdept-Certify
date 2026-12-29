import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');
const ROUTES = ['src/app/api/validate/static/route.ts', 'src/app/api/validate/dynamic/route.ts'];

describe('Layer 4 — Sign-in and grading endpoint hardening', () => {
  it('does not link a new sign-in to an existing account by email', () => {
    expect(read('src/lib/auth.ts')).not.toMatch(/allowDangerousEmailAccountLinking\s*:\s*true/);
  });

  it('GitHub sign-in asks only for read:user and user:email, never for write access', () => {
    const auth = read('src/lib/auth.ts');
    expect(auth).toContain('scope: GITHUB_SIGN_IN_SCOPE,');
    expect(auth).not.toMatch(/scope:\s*['"`]/);
    expect(read('src/lib/github-scopes.ts')).toContain("export const GITHUB_SIGN_IN_SCOPE = 'read:user user:email';");
  });

  it('only the scopes module names public_repo', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.resolve(process.cwd(), dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx|mts|cts|js|mjs|cjs|json)$/.test(entry.name) && rel !== 'src/lib/github-scopes.ts' && read(rel).includes('public_repo')) {
          offenders.push(rel);
        }
      }
    };
    walk('src');
    expect(offenders).toEqual([]);
  });

  it('only the sync re-authenticate button asks for write access (GITHUB_SYNC_SCOPE)', () => {
    const ws = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    expect(ws).toContain("import { GITHUB_SYNC_SCOPE } from '@/lib/github-scopes';");
    expect(ws.match(/GITHUB_SYNC_SCOPE/g)).toHaveLength(2); // the import + one use
    const label = ws.indexOf("{tSync('reauthButton')}");
    const use = ws.indexOf('{ scope: GITHUB_SYNC_SCOPE }');
    expect(label).toBeGreaterThan(-1);
    expect(use).toBeGreaterThan(ws.lastIndexOf('<button', label));
    expect(use).toBeLessThan(label);
  });

  it('grading routes take the user only from the session, never from the request body', () => {
    for (const route of ROUTES) {
      const src = read(route);
      expect(src, route).not.toContain('body.userId');
      expect(src, route).toContain('const candidateUserId = session?.user?.id;');
    }
  });

  it('grading routes apply the per-IP and the hourly per-user limits', () => {
    for (const route of ROUTES) {
      const src = read(route);
      expect(src, route).toContain('checkIpLimit(req, isEn)');
      expect(src, route).toContain('checkHourlyUserLimit(userId, isEn)');
    }
  });
});
