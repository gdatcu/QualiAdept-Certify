import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');
const ROUTES = ['src/app/api/validate/static/route.ts', 'src/app/api/validate/dynamic/route.ts'];

describe('Layer 4 — Sign-in and grading endpoint hardening', () => {
  it('does not link a new sign-in to an existing account by email', () => {
    expect(read('src/lib/auth.ts')).not.toMatch(/allowDangerousEmailAccountLinking\s*:\s*true/);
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
