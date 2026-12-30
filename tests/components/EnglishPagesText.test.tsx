import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotFound from '@/app/[locale]/not-found';
import ErrorPage from '@/app/[locale]/error';
import EnrollForm from '@/app/[locale]/enroll/EnrollForm';

// English pages must not show Romanian text (audit 30 Dec 2026): the 404 and error pages and the
// enroll form follow the page language; Romanian stays for /ro.
const intl = vi.hoisted(() => ({ locale: 'en' }));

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

const mockVerifyToken = vi.fn();
vi.mock('@/app/actions/enroll', () => ({
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
}));

const ROMANIAN_LETTERS = /[ăâîșțşţĂÂÎȘȚŞŢ]/;

describe('English pages show English text', () => {
  beforeEach(() => {
    intl.locale = 'en';
    mockVerifyToken.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('404 page: English on /en, Romanian on /ro', () => {
    const { container, unmount } = render(<NotFound />);
    expect(screen.getByText("Oops! The page you are looking for doesn't exist, has been moved, or you don't have permission to open it.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/');
    expect(container.textContent).not.toMatch(ROMANIAN_LETTERS);
    unmount();

    intl.locale = 'ro';
    render(<NotFound />);
    expect(screen.getByText(/^Ups! Pagina pe care o cauți nu există/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Întoarce-te la Dashboard' })).toBeInTheDocument();
  });

  it('error page: English on /en, Romanian on /ro', () => {
    const { container, unmount } = render(<ErrorPage error={new Error('boom')} reset={vi.fn()} />);
    expect(screen.getByText('Something went wrong while loading this page. Sorry for the inconvenience!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(ROMANIAN_LETTERS);
    unmount();

    intl.locale = 'ro';
    render(<ErrorPage error={new Error('boom')} reset={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument();
  });

  it('enroll form in English: labels, empty-code error, and it asks the action for English', async () => {
    const user = userEvent.setup();
    const { container } = render(<EnrollForm locale="en" />);
    expect(container.textContent).not.toMatch(ROMANIAN_LETTERS);

    await user.click(screen.getByRole('button', { name: /Unlock the course/ }));
    expect(await screen.findByText('Please enter your access code.')).toBeInTheDocument();
    expect(mockVerifyToken).not.toHaveBeenCalled();

    mockVerifyToken.mockResolvedValue({ success: false, error: 'Incorrect access code.' });
    await user.type(screen.getByLabelText(/Access code/), 'WRONG');
    await user.click(screen.getByRole('button', { name: /Unlock the course/ }));
    expect(await screen.findByText('Incorrect access code.')).toBeInTheDocument();
    const sent = mockVerifyToken.mock.calls[0][0] as FormData;
    expect(sent.get('token')).toBe('WRONG');
    expect(sent.get('locale')).toBe('en');
    expect(container.textContent).not.toMatch(ROMANIAN_LETTERS);
  });

  it('enroll form without a locale stays Romanian and sends locale=ro', async () => {
    const user = userEvent.setup();
    mockVerifyToken.mockResolvedValue({ success: false, error: 'Cod de acces incorect.' });
    render(<EnrollForm />);
    await user.type(screen.getByLabelText(/Cod de Acces/), 'X');
    await user.click(screen.getByRole('button', { name: /Deblochează Cursul/ }));
    expect(await screen.findByText('Cod de acces incorect.')).toBeInTheDocument();
    expect((mockVerifyToken.mock.calls[0][0] as FormData).get('locale')).toBe('ro');
  });
});
