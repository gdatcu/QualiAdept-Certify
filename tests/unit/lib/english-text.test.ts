import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { verifyToken } from '@/app/actions/enroll';
import { POST } from '@/app/api/github/sync/route';
import { evaluateStaticRules, parseSubmissionFiles } from '@/lib/static-evaluator';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import * as githubSync from '@/lib/github-sync';

// English pages must not show Romanian text (audit 30 Dec 2026). Romanian stays the default when
// no locale is sent, so the existing Romanian tests keep passing unchanged.
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    assignment: { findUnique: vi.fn() },
    submission: { findFirst: vi.fn() },
  },
}));
vi.mock('@/lib/auth', () => ({ getAuthSession: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/github-sync', () => ({ syncModuleCodeToGitHub: vi.fn() }));

const ROMANIAN_LETTERS = /[ăâîșțşţĂÂÎȘȚŞŢ]/;
const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

function enrollForm(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

describe('enroll action answers in English when the form says locale=en', () => {
  const original = process.env.ENROLLMENT_TOKEN;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ENROLLMENT_TOKEN = 'RIGHT';
  });
  afterEach(() => {
    if (original === undefined) delete process.env.ENROLLMENT_TOKEN;
    else process.env.ENROLLMENT_TOKEN = original;
  });

  it('signed out, empty code, locked, wrong code', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce(null);
    expect((await verifyToken(enrollForm({ token: 'X', locale: 'en' }))).error).toBe(
      'Sign-in required: please sign in with GitHub.'
    );

    vi.mocked(getAuthSession).mockResolvedValue({ user: { id: 'u-1' } } as never);
    expect((await verifyToken(enrollForm({ locale: 'en' }))).error).toBe('Please enter your access code.');

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: 'u-1',
      failedAttempts: 5,
      lockoutUntil: new Date(Date.now() + 60_000),
    } as never);
    expect((await verifyToken(enrollForm({ token: 'X', locale: 'en' }))).error).toMatch(/^Account temporarily locked/);

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({ id: 'u-1', failedAttempts: 0, lockoutUntil: null } as never);
    const wrong = await verifyToken(enrollForm({ token: 'WRONG', locale: 'en' }));
    expect(wrong).toEqual({ success: false, error: 'Incorrect access code.' });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: expect.objectContaining({ failedAttempts: 1 }),
    });
  });

  it('keeps Romanian for locale=ro', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({ user: { id: 'u-1' } } as never);
    expect((await verifyToken(enrollForm({ locale: 'ro' }))).error).toBe('Te rugăm să introduci codul de acces.');
  });

  it('every English message is free of Romanian letters', () => {
    const src = read('src/app/actions/enroll.ts');
    const en = src.slice(src.indexOf('  en: {'), src.indexOf('  ro: {'));
    expect(en.length).toBeGreaterThan(100);
    expect(en).not.toMatch(ROMANIAN_LETTERS);
  });
});

describe('/api/github/sync answers in English when the workspace sends locale=en', () => {
  // After the portfolio code date (the learner lock before it: tests/security/githubSyncLock.test.ts).
  const originalPublicFrom = process.env.PORTFOLIO_CODE_PUBLIC_FROM;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PORTFOLIO_CODE_PUBLIC_FROM = '2026-01-01T00:00:00Z';
  });
  afterEach(() => {
    if (originalPublicFrom === undefined) delete process.env.PORTFOLIO_CODE_PUBLIC_FROM;
    else process.env.PORTFOLIO_CODE_PUBLIC_FROM = originalPublicFrom;
  });

  const post = (body: Record<string, unknown>) =>
    POST(new Request('http://localhost:3000/api/github/sync', { method: 'POST', body: JSON.stringify(body) }));

  it('401 and 404 messages follow the locale', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce(null);
    const res401 = await post({ assignmentId: 'a-1', locale: 'en' });
    expect(res401.status).toBe(401);
    expect((await res401.json()).error).toBe('Sign-in required: please sign in with GitHub.');

    vi.mocked(getAuthSession).mockResolvedValueOnce({ user: { id: 'u-1' } } as never);
    vi.mocked(prisma.assignment.findUnique).mockResolvedValueOnce(null);
    const res404 = await post({ assignmentId: 'missing', locale: 'en' });
    expect(res404.status).toBe(404);
    expect((await res404.json()).error).toBe('The assignment was not found.');

    vi.mocked(getAuthSession).mockResolvedValueOnce(null);
    expect((await (await post({ assignmentId: 'a-1' })).json()).error).toMatch(/^Autentificare necesară/);
  });

  it('sync failures use English text per error code, Romanian text otherwise', async () => {
    const assignment = { id: 'a-9', title: 'Sesiunea 9', module: 9, validationType: 'STATIC' };
    const timeout = {
      success: false,
      error: 'SYNC_TIMEOUT',
      message: 'Sincronizarea cu GitHub a depășit limita de timp (timeout). Te rugăm să reîncerci.',
    };
    const codePayload = JSON.stringify({ files: { 'playwright.config.ts': 'export default {};' } });

    vi.mocked(getAuthSession).mockResolvedValue({ user: { id: 'u-1' } } as never);
    vi.mocked(prisma.assignment.findUnique).mockResolvedValue(assignment as never);
    vi.mocked(githubSync.syncModuleCodeToGitHub).mockResolvedValue(timeout as never);

    const en = await post({ assignmentId: 'a-9', codePayload, locale: 'en' });
    expect(en.status).toBe(504);
    const enJson = await en.json();
    expect(enJson).toEqual({ error: 'GitHub sync timed out. Please try again.', code: 'SYNC_TIMEOUT' });

    const ro = await post({ assignmentId: 'a-9', codePayload });
    expect((await ro.json()).error).toBe(timeout.message);

    vi.mocked(githubSync.syncModuleCodeToGitHub).mockResolvedValue({
      success: false,
      error: 'SOMETHING_NEW',
      message: 'Ceva nou.',
    } as never);
    expect((await (await post({ assignmentId: 'a-9', codePayload, locale: 'en' })).json()).error).toBe('GitHub sync failed.');
  });

  it('the workspace sends its locale with every sync request', () => {
    const src = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    const call = src.slice(src.indexOf("fetch('/api/github/sync'"), src.indexOf("fetch('/api/github/sync'") + 400);
    expect(call).toMatch(/targetFile,\s*locale,\s*\}\)/);
  });

  it('English sync texts are free of Romanian letters', () => {
    const src = read('src/app/api/github/sync/route.ts');
    const en = src.slice(src.indexOf('  en: {'), src.indexOf('  ro: {'));
    const byCode = src.slice(src.indexOf('const SYNC_ERROR_TEXT_EN'), src.indexOf('export async function POST'));
    expect(en.length).toBeGreaterThan(100);
    expect(byCode.length).toBeGreaterThan(100);
    expect(en + byCode).not.toMatch(ROMANIAN_LETTERS);
  });
});

describe('other English texts found by the audit', () => {
  it('static check of a file without rules reads in English', () => {
    const parsedFiles = parseSubmissionFiles({ files: { 'index.html': '<main></main>', 'style.css': 'main {}' } });
    const en = evaluateStaticRules({ validationRulesJson: '[]', parsedFiles, locale: 'en', targetFileFilter: 'style.css' });
    expect(en.checks).toHaveLength(1);
    expect(en.checks[0].check).toBe('Check style.css');
    expect(en.checks[0].passed).toBe(true);
    expect(`${en.checks[0].check} ${en.checks[0].message}`).not.toMatch(ROMANIAN_LETTERS);

    const ro = evaluateStaticRules({ validationRulesJson: '[]', parsedFiles, locale: 'ro', targetFileFilter: 'style.css' });
    expect(ro.checks[0].check).toBe('Validare style.css');
  });

  it('the PDF engine line is bilingual like the rest of the certificate', () => {
    const tpl = read('src/components/CertificateTemplate.tsx');
    expect(tpl).toContain('Validare automată / Automated validation:');
    expect(tpl).toContain('suite de teste promovate / test suites passed');
    expect(tpl).not.toContain('Motor de Evaluare');
  });

  it('the English pages of the enroll flow are not hard-coded Romanian', () => {
    const page = read('src/app/[locale]/enroll/page.tsx');
    expect(page).toContain("'Private course access'");
    expect(page).toContain("<EnrollForm locale={isRo ? 'ro' : 'en'} />");
  });

  it('en.json has no Romanian letters', () => {
    expect(read('src/messages/en.json')).not.toMatch(ROMANIAN_LETTERS);
  });
});
