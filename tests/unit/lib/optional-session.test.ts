import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Preview deployments of feature branches have no NEXTAUTH_SECRET and no DATABASE_URL (both are
// set only for Production and the staging branch). The public home page must still render there
// and in any auth or database outage, signed out and with a notice, instead of a server error.

const getServerSession = vi.fn();
vi.mock('next-auth', () => ({ getServerSession: (...args: unknown[]) => getServerSession(...args) }));
vi.mock('next-auth/providers/github', () => ({ default: () => ({ id: 'github' }) }));
vi.mock('@auth/prisma-adapter', () => ({ PrismaAdapter: () => ({}) }));
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T,>(fn: T) => fn,
}));

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
  });
}

describe('getOptionalAuthSession (public pages only)', () => {
  beforeEach(() => {
    getServerSession.mockReset();
  });

  it('returns the session when it can be read', async () => {
    const session = { user: { id: 'u1', role: 'STUDENT' } };
    getServerSession.mockResolvedValue(session);
    const { getOptionalAuthSession } = await import('@/lib/auth');
    await expect(getOptionalAuthSession()).resolves.toBe(session);
  });

  it('treats a session that cannot be read (NO_SECRET) as signed out', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    getServerSession.mockRejectedValue(
      new Error('There is a problem with the server configuration. Check the server logs for more information.')
    );
    const { getOptionalAuthSession } = await import('@/lib/auth');
    await expect(getOptionalAuthSession()).resolves.toBeNull();
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it('getAuthSession still fails loudly for everything that decides access', async () => {
    getServerSession.mockRejectedValue(new Error('NO_SECRET'));
    const { getAuthSession } = await import('@/lib/auth');
    await expect(getAuthSession()).rejects.toThrow('NO_SECRET');
  });

  it('only the public home page uses it', () => {
    const users = sourceFiles(path.resolve(process.cwd(), 'src'))
      .filter((f) => read(f).includes('getOptionalAuthSession'))
      .map((f) => path.relative(process.cwd(), f).split(path.sep).join('/'))
      .sort();
    expect(users).toEqual(['src/app/[locale]/page.tsx', 'src/lib/auth.ts']);
  });
});

describe('Home page renders without the database', () => {
  const page = read('src/app/[locale]/page.tsx');

  it('reads the session with getOptionalAuthSession, not getAuthSession', () => {
    expect(page).toContain('getOptionalAuthSession()');
    expect(page).not.toMatch(/\bgetAuthSession\b/);
  });

  it('loads the curriculum through a guarded loader and shows a notice when it fails', () => {
    expect(page).toMatch(/async function loadAssignments\(\)\s*\{\s*try \{/);
    expect(page).toContain('loadAssignments(),');
    expect(page).toContain('{!curriculumLoaded && (');
    expect(page).toContain('Lista modulelor nu poate fi încărcată acum.');
    expect(page).toContain('The module list can’t be loaded right now.');
  });
});
