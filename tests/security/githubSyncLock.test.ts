import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { POST } from '@/app/api/github/sync/route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import * as githubSync from '@/lib/github-sync';
import {
  canSyncCodeToGitHub,
  formatGitHubSyncOpensOn,
  githubSyncLockedNotice,
  DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM,
} from '@/lib/portfolio-visibility';

// "Sync to GitHub" writes to a PUBLIC repo, so before the portfolio code date it would publish an
// answer key (audit 30 Dec 2026). Learners wait for that date; trainers and admins keep the sync.
vi.mock('@/lib/prisma', () => ({
  prisma: {
    assignment: { findUnique: vi.fn() },
    submission: { findFirst: vi.fn() },
  },
}));
vi.mock('@/lib/auth', () => ({ getAuthSession: vi.fn() }));
vi.mock('@/lib/github-sync', () => ({ syncModuleCodeToGitHub: vi.fn() }));

const ROMANIAN_LETTERS = /[ăâîșțşţĂÂÎȘȚŞŢ]/;
const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');
const publicFrom = new Date(DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM);
const during = new Date('2026-12-30T12:00:00Z');
const after = new Date('2027-03-05T09:00:00Z');
const learner = { id: 'u-1', role: 'STUDENT' };

describe('Layer 4 — Who may sync passed code to a public GitHub repo', () => {
  it('learners wait for the portfolio code date; trainers and admins do not', () => {
    expect(canSyncCodeToGitHub({ viewer: learner, now: during, publicFrom })).toBe(false);
    expect(canSyncCodeToGitHub({ viewer: { id: 't', role: 'TRAINER' }, now: during, publicFrom })).toBe(true);
    expect(canSyncCodeToGitHub({ viewer: { id: 'a', role: 'STUDENT', isAdmin: true }, now: during, publicFrom })).toBe(true);
    expect(canSyncCodeToGitHub({ viewer: learner, now: new Date(publicFrom.getTime() - 1), publicFrom })).toBe(false);
    expect(canSyncCodeToGitHub({ viewer: learner, now: publicFrom, publicFrom })).toBe(true);
    expect(canSyncCodeToGitHub({ viewer: learner, now: after, publicFrom })).toBe(true);
  });

  it('nobody without a user id may sync, before or after the date', () => {
    expect(canSyncCodeToGitHub({ viewer: null, now: after, publicFrom })).toBe(false);
    expect(canSyncCodeToGitHub({ viewer: { role: 'TRAINER' }, now: during, publicFrom })).toBe(false);
  });

  it('names the Bucharest calendar day the sync opens, in the page language', () => {
    expect(formatGitHubSyncOpensOn(publicFrom, 'en')).toBe('5 March 2027');
    expect(formatGitHubSyncOpensOn(publicFrom, 'ro')).toBe('5 martie 2027');
    const en = githubSyncLockedNotice(publicFrom, 'en');
    expect(en).toContain('Sync to GitHub opens on 5 March 2027');
    expect(en).not.toMatch(ROMANIAN_LETTERS);
    expect(githubSyncLockedNotice(publicFrom, 'ro')).toContain('Sincronizarea pe GitHub se deschide pe 5 martie 2027');
  });
});

describe('Layer 4 — /api/github/sync refuses learners before the portfolio code date', () => {
  const originalPublicFrom = process.env.PORTFOLIO_CODE_PUBLIC_FROM;
  const post = (body: Record<string, unknown>) =>
    POST(new Request('http://localhost:3000/api/github/sync', { method: 'POST', body: JSON.stringify(body) }));
  const codePayload = JSON.stringify({ files: { 'index.html': '<h1>Answer</h1>' } });

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.PORTFOLIO_CODE_PUBLIC_FROM;
    vi.useFakeTimers({ now: during, toFake: ['Date'] });
    vi.mocked(prisma.assignment.findUnique).mockResolvedValue({
      id: 'a-1',
      title: 'Sesiunea 1',
      module: 1,
      validationType: 'STATIC',
    } as never);
    vi.mocked(githubSync.syncModuleCodeToGitHub).mockResolvedValue({
      success: true,
      repoUrl: 'https://github.com/student/qualiadept-task-tracker',
      commitUrl: 'https://github.com/student/qualiadept-task-tracker/commit/1',
      filePath: 'index.html',
    } as never);
  });
  afterEach(() => {
    vi.useRealTimers();
    if (originalPublicFrom === undefined) delete process.env.PORTFOLIO_CODE_PUBLIC_FROM;
    else process.env.PORTFOLIO_CODE_PUBLIC_FROM = originalPublicFrom;
  });

  it('a learner gets 403 before any database read or GitHub call (EN and RO)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ user: learner } as never);

    const en = await post({ assignmentId: 'a-1', codePayload, locale: 'en' });
    expect(en.status).toBe(403);
    const enJson = await en.json();
    expect(enJson.code).toBe('SYNC_NOT_YET_AVAILABLE');
    expect(enJson.error).toContain('5 March 2027');
    expect(enJson.error).not.toMatch(ROMANIAN_LETTERS);

    const ro = await post({ assignmentId: 'a-1', codePayload });
    expect(ro.status).toBe(403);
    expect((await ro.json()).error).toContain('5 martie 2027');

    expect(prisma.assignment.findUnique).not.toHaveBeenCalled();
    expect(prisma.submission.findFirst).not.toHaveBeenCalled();
    expect(githubSync.syncModuleCodeToGitHub).not.toHaveBeenCalled();
  });

  it('a learner may not get around it with a body role, a stored submission or a target file', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ user: learner } as never);
    const res = await post({ assignmentId: 'a-1', role: 'TRAINER', isAdmin: true, targetFile: 'index.html' });
    expect(res.status).toBe(403);
    expect(prisma.submission.findFirst).not.toHaveBeenCalled();
    expect(githubSync.syncModuleCodeToGitHub).not.toHaveBeenCalled();
  });

  it('trainers and admins still sync before the date', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({ user: { id: 't-1', role: 'TRAINER' } } as never);
    expect((await post({ assignmentId: 'a-1', codePayload })).status).toBe(200);
    vi.mocked(getAuthSession).mockResolvedValueOnce({ user: { id: 'a-1', role: 'STUDENT', isAdmin: true } } as never);
    expect((await post({ assignmentId: 'a-1', codePayload })).status).toBe(200);
    expect(githubSync.syncModuleCodeToGitHub).toHaveBeenCalledTimes(2);
  });

  it('learners sync again from the date on', async () => {
    vi.setSystemTime(publicFrom);
    vi.mocked(getAuthSession).mockResolvedValue({ user: learner } as never);
    expect((await post({ assignmentId: 'a-1', codePayload })).status).toBe(200);
    expect(githubSync.syncModuleCodeToGitHub).toHaveBeenCalledTimes(1);
  });

  it('follows PORTFOLIO_CODE_PUBLIC_FROM like the portfolio page', async () => {
    process.env.PORTFOLIO_CODE_PUBLIC_FROM = '2026-12-01T00:00:00Z';
    vi.mocked(getAuthSession).mockResolvedValue({ user: learner } as never);
    expect((await post({ assignmentId: 'a-1', codePayload })).status).toBe(200);
  });
});

describe('Layer 4 — Every way to sync goes through the date check', () => {
  it('only the sync route calls syncModuleCodeToGitHub, after the check and before any DB read', () => {
    const callers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(path.resolve(process.cwd(), dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(entry.name) && rel !== 'src/lib/github-sync.ts' && read(rel).includes('syncModuleCodeToGitHub(')) {
          callers.push(rel);
        }
      }
    };
    walk('src');
    expect(callers).toEqual(['src/app/api/github/sync/route.ts']);

    const route = read('src/app/api/github/sync/route.ts');
    const check = route.indexOf('if (!canSyncCodeToGitHub(');
    expect(check).toBeGreaterThan(route.indexOf('const session = await getAuthSession();'));
    expect(check).toBeLessThan(route.indexOf('prisma.'));
    expect(check).toBeLessThan(route.indexOf('syncModuleCodeToGitHub({'));
    expect(route).toContain('const viewer = { id: userId, role: session.user.role, isAdmin: session.user.isAdmin };');
  });

  it('the workspace shows the 5 sync buttons only when the page allows it, else the notice', () => {
    const page = read('src/app/[locale]/assignment/[id]/page.tsx');
    expect(page).toContain('canSyncCodeToGitHub({ viewer: syncViewer, publicFrom: codePublicFrom })');
    expect(page).toContain('githubSyncLockedNotice={githubSyncNotice}');

    const ws = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    expect(ws).toContain('const canSyncToGitHub = !githubSyncLockedNotice;');
    const calls = [...ws.matchAll(/onClick=\{\(\) => triggerGitHubSync\(/g)].map((m) => m.index ?? 0);
    expect(calls).toHaveLength(5);
    for (const at of calls) {
      // The nearest guard sits just before each button (the wrapper or its condition).
      expect(at - ws.lastIndexOf('canSyncToGitHub', at)).toBeLessThan(700);
    }
    expect(ws.match(/data-testid="github-sync-locked"/g)).toHaveLength(2);
  });
});
