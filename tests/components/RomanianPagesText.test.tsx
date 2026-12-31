import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { NextRequest } from 'next/server';
import NotFound from '@/app/[locale]/not-found';
import ErrorPage from '@/app/[locale]/error';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import HeaderAuth from '@/components/HeaderAuth';
import { POST as saveProfile } from '@/app/api/user/profile/route';
import { getAuthSession } from '@/lib/auth';

// Romanian pages must not show English text (audit item (c), 31 Dec 2026), the mirror of
// EnglishPagesText.test.tsx: every text below follows the page language; English stays for /en.
const intl = vi.hoisted(() => ({ locale: 'ro' }));

vi.mock('next-intl', () => ({
  useLocale: () => intl.locale,
  useTranslations: () => (key: string) => key,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => {
    const React = require('react');
    return React.createElement('a', { href, ...props }, children);
  },
}));

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { update: vi.fn() } },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

const ENGLISH_TITLES = /Not Found|Server Error|Error Digest|Toggle menu/;

function read(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
}

function profileRequest(body: Record<string, unknown>, cookie?: string): NextRequest {
  return new NextRequest('http://localhost:3000/api/user/profile', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: cookie ? { cookie } : undefined,
  });
}

describe('Romanian pages show Romanian text', () => {
  beforeEach(() => {
    intl.locale = 'ro';
    vi.mocked(getAuthSession).mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('404 page: Romanian title on /ro, English on /en', () => {
    const { container, unmount } = render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1, name: '404 - Pagină negăsită' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(ENGLISH_TITLES);
    unmount();

    intl.locale = 'en';
    render(<NotFound />);
    expect(screen.getByRole('heading', { level: 1, name: '404 - Not Found' })).toBeInTheDocument();
  });

  it('error page: Romanian title and digest label on /ro, English on /en', () => {
    const error = Object.assign(new Error('boom'), { digest: 'abc123' });
    const { container, unmount } = render(<ErrorPage error={error} reset={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: '500 - Eroare de server' })).toBeInTheDocument();
    expect(screen.getByText('Cod eroare: abc123')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(ENGLISH_TITLES);
    unmount();

    intl.locale = 'en';
    render(<ErrorPage error={error} reset={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: '500 - Server Error' })).toBeInTheDocument();
    expect(screen.getByText('Error Digest: abc123')).toBeInTheDocument();
  });

  it('language switcher: group label follows the page language', () => {
    const { unmount } = render(<LanguageSwitcher />);
    expect(screen.getByRole('group', { name: 'Limbă' })).toBeInTheDocument();
    unmount();

    intl.locale = 'en';
    render(<LanguageSwitcher />);
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
  });

  it('mobile menu button: label follows the page language', () => {
    const { unmount } = render(<HeaderAuth />);
    expect(screen.getByRole('button', { name: 'Deschide sau închide meniul' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /toggle menu/i })).not.toBeInTheDocument();
    unmount();

    intl.locale = 'en';
    render(<HeaderAuth />);
    expect(screen.getByRole('button', { name: 'Toggle menu' })).toBeInTheDocument();
  });

  it('profile save errors follow the locale the modal sends (English without one)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ user: { id: 'u-1' } } as never);
    const bad = { linkedinUrl: 'https://invalid-site.com/user' };

    const ro = await saveProfile(profileRequest({ ...bad, locale: 'ro' }));
    expect(ro.status).toBe(400);
    expect((await ro.json()).error).toBe('Format URL invalid. Folosește un link valid de LinkedIn sau GitHub.');

    const en = await saveProfile(profileRequest({ ...bad, locale: 'en' }, 'NEXT_LOCALE=ro'));
    expect((await en.json()).error).toBe('Invalid URL format. Must be a valid LinkedIn/GitHub URL.');

    const none = await saveProfile(profileRequest(bad));
    expect((await none.json()).error).toBe('Invalid URL format. Must be a valid LinkedIn/GitHub URL.');
  });

  it('profile 401 before the body is read: the next-intl cookie decides', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const ro = await saveProfile(profileRequest({ aboutMe: 'x' }, 'NEXT_LOCALE=ro'));
    expect(ro.status).toBe(401);
    expect((await ro.json()).error).toBe('Neautorizat: conectează-te ca să îți actualizezi profilul.');

    const en = await saveProfile(profileRequest({ aboutMe: 'x' }));
    expect((await en.json()).error).toBe('Unauthorized: Please sign in to update your profile.');
  });

  it('the profile modal sends the page locale', () => {
    expect(read('src/components/EditProfileModal.tsx')).toMatch(/isProfilePublic,\s*locale,\s*\}\)/);
  });

  // Server pages, the workspace and the grading routes: each English text from the audit list sits in a
  // branch next to its Romanian twin (`ro ? 'Romanian' : 'English'`, `isEn ? 'English' : 'Romanian'` or a
  // per-language map), never on its own.
  const PAIRS: Record<string, [string, string][]> = {
    'src/app/[locale]/enroll/page.tsx': [['Portal de înscriere QualiAdept', 'QualiAdept Enrollment Portal']],
    'src/app/[locale]/page.tsx': [
      ['QualiAdept Certify | Platformă de învățare QA Automation', 'QualiAdept Certify | QA Automation Learning Platform'],
      [' • Ciornă', ' • Draft'],
    ],
    'src/app/[locale]/portfolio/[userId]/page.tsx': [
      ['Portofoliul cursantului', 'Learner portfolio'],
      ['Cod QA Automation și teste E2E Playwright scrise de', 'QA Automation code and Playwright E2E work by'],
      ['← Acasă QualiAdept', '← QualiAdept Home'],
      ['abia își începe drumul în QA Automation!', 'is just starting their QA Automation journey!'],
      ['Revino în curând pentru proiectele validate', 'Check back soon for their validated projects'],
    ],
    'src/app/[locale]/leaderboard/page.tsx': [
      ["'Clasament'", ": 'Leaderboard'"],
      ['Clasamentul cursanților și progresul tehnic verificat', 'Top student rankings and verified technical progress'],
      ['👑 INGINER QA CAMPION', '👑 CHAMPION QA ENGINEER'],
      ['#2 EXECUTANT TĂCUT DE COD', '#2 SILENT CODE RUNNER'],
      ['#3 CAMPION LA AUTOMATIZARE', '#3 AUTOMATION CHAMP'],
    ],
    'src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx': [
      ['Se încarcă editorul VS Code...', 'Loading VS Code engine...'],
      ['Previzualizare live a aplicației', 'Live Application Sandbox Preview'],
      ['Iframe izolat (HTML + CSS + JS)', 'Sandboxed Iframe (HTML + CSS + JS)'],
      ['Reîncarcă previzualizarea', 'Reload sandbox preview'],
      ['🔄 Reîncarcă previzualizarea', '🔄 Reload Preview'],
      ['Previzualizare aplicație QualiAdept (sandbox)', 'QualiAdept App Preview Sandbox'],
      ['Sincronizare automată GitHub', 'GitHub Auto-Sync'],
      ['Notificare sincronizare GitHub', 'GitHub Sync Notice'],
      ['înainte de a trimite codul.', 'before submitting code.'],
      ['înainte de a verifica codul.', 'before checking code.'],
      ['Serverul de validare a răspuns cu codul de eroare', 'Validation server returned error code'],
      ['Eroare de rețea la trimiterea codului.', 'Network error occurred while submitting code.'],
      ['Eroare de rețea la verificarea fișierului.', 'Network error occurred while checking file.'],
    ],
    'src/app/api/validate/dynamic/route.ts': [
      ['Câmp obligatoriu lipsă sau invalid: assignmentId', 'Missing or invalid required field: assignmentId'],
      ['Tema nu a fost găsită.', 'Assignment not found'],
      ['Acces interzis: finalizează mai întâi modulele anterioare', 'Forbidden: You must complete prior modules'],
      ['Te rugăm să aștepți câteva secunde', 'Please wait a few seconds before submitting again.'],
      ['Limită depășită: maximum 10 evaluări pe minut', 'Rate limit exceeded. Maximum 10 evaluations per minute'],
      ['Eroare internă de server', 'Internal Server Error'],
    ],
    'src/app/api/validate/static/route.ts': [
      ['Acces interzis: trebuie să fii înscris la curs', 'Forbidden: Enrollment required to submit assignments.'],
      ['Te rugăm să aștepți câteva secunde', 'Please wait a few seconds before submitting again.'],
      ['Limită depășită: maximum 10 evaluări pe minut', 'Rate limit exceeded. Maximum 10 evaluations per minute'],
      ['Tema nu a fost găsită. Reîncarcă pagina din Dashboard.', 'Assignment not found. Please refresh the page'],
      ['Eroare internă de server', 'Internal Server Error'],
    ],
  };

  it('grading routes: Romanian only when the request says locale ro, English (unchanged) without one', () => {
    for (const file of ['src/app/api/validate/dynamic/route.ts', 'src/app/api/validate/static/route.ts']) {
      const src = read(file);
      expect(src, file).toContain("explicitRo = typeof body.locale === 'string' && body.locale.toLowerCase() === 'ro';");
      expect(src, file).toMatch(/error: explicitRo\s*\?\s*'Te rugăm să aștepți câteva secunde/);
    }
  });

  for (const [file, pairs] of Object.entries(PAIRS)) {
    it(`${file}: English text only next to its Romanian twin`, () => {
      const src = read(file);
      for (const [ro, en] of pairs) {
        expect(src, `${file}: ${ro}`).toContain(ro);
        let at = src.indexOf(en);
        expect(at, `${file}: ${en}`).toBeGreaterThanOrEqual(0);
        while (at >= 0) {
          const around = src.slice(Math.max(0, at - 400), at + en.length + 400);
          expect(around, `${file}: "${en}" needs "${ro}" next to it`).toContain(ro);
          at = src.indexOf(en, at + en.length);
        }
      }
    });
  }
});
