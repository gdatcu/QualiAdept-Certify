import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HeaderAuth from '@/components/HeaderAuth';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import EnrollForm from '@/app/[locale]/enroll/EnrollForm';
import { useSession, signIn, signOut } from 'next-auth/react';

const mockReplace = vi.fn();
const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock('@/i18n/routing', () => ({
  routing: {
    locales: ['en', 'ro'],
    defaultLocale: 'en',
  },
  Link: ({ children, href, ...props }: any) => {
    const React = require('react');
    return React.createElement('a', { href, ...props }, children);
  },
  redirect: vi.fn(),
  usePathname: () => '/privacy',
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    refresh: mockRefresh,
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => '/en/enroll',
  useSearchParams: () => new URLSearchParams(),
}));

const mockVerifyToken = vi.fn();
vi.mock('@/app/actions/enroll', () => ({
  verifyToken: (...args: unknown[]) => mockVerifyToken(...args),
}));

describe('Layer 2 — Component Integration: Multi-Component User Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('LanguageSwitcher Flow', () => {
    it('switches locale from EN to RO via router.replace and ignores clicking active locale', async () => {
      const user = userEvent.setup();
      render(<LanguageSwitcher />);

      const enButton = screen.getByRole('button', { name: /EN/i });
      const roButton = screen.getByRole('button', { name: /RO/i });

      // Active locale is 'en' (from global setup), clicking EN should be a no-op
      await user.click(enButton);
      expect(mockReplace).not.toHaveBeenCalled();

      // Clicking RO triggers locale switch
      await user.click(roButton);
      expect(mockReplace).toHaveBeenCalledWith('/privacy', { locale: 'ro' });
    });
  });

  describe('HeaderAuth Navigation, Role Gates & Mobile Drawer Flow', () => {
    it('allows unauthenticated user to trigger GitHub OAuth sign-in', async () => {
      const user = userEvent.setup();
      vi.mocked(useSession).mockReturnValue({
        data: null,
        status: 'unauthenticated',
        update: vi.fn(),
      } as any);

      render(<HeaderAuth />);
      const signInBtn = screen.getByRole('button', { name: /signIn|GitHub/i });
      await user.click(signInBtn);

      expect(signIn).toHaveBeenCalledWith('github');
    });

    it('opens mobile drawer for authenticated student, exposes navigation, and signs out cleanly', async () => {
      const user = userEvent.setup();
      vi.mocked(useSession).mockReturnValue({
        data: {
          user: {
            id: 'student-42',
            name: 'Elena QA',
            email: 'elena@qualiadept.eu',
            role: 'STUDENT',
            isEnrolled: true,
            isAdmin: false,
          },
        },
        status: 'authenticated',
        update: vi.fn(),
      } as any);

      render(<HeaderAuth />);

      const menuToggle = screen.getByRole('button', { name: /toggle menu/i });
      await user.click(menuToggle);

      // Mobile drawer displays leaderboard & sign-out, but NOT admin/trainer links
      const leaderboardLinks = screen.getAllByRole('link', { name: /leaderboard/i });
      expect(leaderboardLinks.length).toBeGreaterThanOrEqual(2);
      expect(screen.queryByRole('link', { name: /adminPanel/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /godMode/i })).not.toBeInTheDocument();

      const signOutButtons = screen.getAllByRole('button', { name: /signOut/i });
      await user.click(signOutButtons[signOutButtons.length - 1]);

      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('shows both Admin Panel and God Mode links for TRAINER role', () => {
      vi.mocked(useSession).mockReturnValue({
        data: {
          user: {
            id: 'trainer-1',
            name: 'Mentor QA',
            role: 'TRAINER',
            isEnrolled: true,
            isAdmin: true,
          },
        },
        status: 'authenticated',
        update: vi.fn(),
      } as any);

      render(<HeaderAuth />);
      expect(screen.getByRole('link', { name: /adminPanel/i })).toHaveAttribute('href', '/admin');
      expect(screen.getByRole('link', { name: /godMode/i })).toHaveAttribute('href', '/trainer');
    });
  });

  describe('EnrollForm Validation, Submission & XSS Safety Flow', () => {
    it('shows validation error when submitting an empty token', async () => {
      const user = userEvent.setup();
      vi.mocked(useSession).mockReturnValue({
        data: { user: { id: 'u-1', name: 'Student' } },
        status: 'authenticated',
        update: vi.fn(),
      } as any);

      render(<EnrollForm />);
      await user.click(screen.getByRole('button', { name: /Deblochează Cursul/i }));

      expect(await screen.findByText(/Te rugăm să introduci codul de acces/i)).toBeInTheDocument();
      expect(mockVerifyToken).not.toHaveBeenCalled();
    });

    it('submits valid token, updates session, and navigates home', async () => {
      const user = userEvent.setup();
      const mockUpdate = vi.fn().mockResolvedValue({});
      vi.mocked(useSession).mockReturnValue({
        data: { user: { id: 'u-1', name: 'Student' } },
        status: 'authenticated',
        update: mockUpdate,
      } as any);
      mockVerifyToken.mockResolvedValue({ success: true });

      render(<EnrollForm />);
      await user.type(screen.getByLabelText(/Cod de Acces/i), 'QA-2026-VALID');
      await user.click(screen.getByRole('button', { name: /Deblochează Cursul/i }));

      await waitFor(() => {
        expect(mockVerifyToken).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith({ isEnrolled: true });
        expect(mockPush).toHaveBeenCalledWith('/');
        expect(mockRefresh).toHaveBeenCalled();
      });
    });

    it('renders server errors safely without executing XSS payloads', async () => {
      const user = userEvent.setup();
      vi.mocked(useSession).mockReturnValue({
        data: { user: { id: 'u-1', name: 'Student' } },
        status: 'authenticated',
        update: vi.fn(),
      } as any);
      const xssPayload = '<img src=x onerror="window.__xssTriggered=true">';
      mockVerifyToken.mockResolvedValue({ success: false, error: `Invalid: ${xssPayload}` });

      render(<EnrollForm />);
      await user.type(screen.getByLabelText(/Cod de Acces/i), xssPayload);
      await user.click(screen.getByRole('button', { name: /Deblochează Cursul/i }));

      expect(await screen.findByText(`Invalid: ${xssPayload}`)).toBeInTheDocument();
      expect((window as unknown as { __xssTriggered?: boolean }).__xssTriggered).toBeUndefined();
    });
  });
});
