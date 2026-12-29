import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import CertificateVerification, { VERIFY_PAGE_TITLE } from '@/components/CertificateVerification';
import { generateMetadata } from '@/app/[locale]/verify/[id]/page';
import type { VerificationState, VerifiedCertificate } from '@/lib/certificate';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

const ID = '3f2a9c1e-5b7d-4e2f-9a1b-0c4d6e8f1a2b';
const certificate: VerifiedCertificate = {
  userId: ID,
  name: 'Ana Popescu',
  certificateId: 'CERT-2027-3F2A9C',
  issueDate: '04.03.2027',
  completedAt: new Date('2027-03-04T09:00:00Z'),
  isProfilePublic: true,
};

describe('CertificateVerification (/verify/{id})', () => {
  it('shows a verified certificate with the same name, ID and date as the PDF', () => {
    render(<CertificateVerification locale="en" id={ID} state={{ status: 'verified', certificate }} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('This certificate is valid');
    expect(screen.getByTestId('certificate-holder')).toHaveTextContent('Ana Popescu');
    expect(screen.getByTestId('certificate-id')).toHaveTextContent('CERT-2027-3F2A9C');
    expect(screen.getByTestId('certificate-date')).toHaveTextContent('04.03.2027');
    expect(screen.getByText(/not an ISTQB certification or an accredited exam/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "View the learner's portfolio" })).toHaveAttribute(
      'href',
      `/en/portfolio/${ID}`
    );
    expect(screen.getByRole('link', { name: 'Română' })).toHaveAttribute('href', `/ro/verify/${ID}`);
  });

  it('renders Romanian text and hides the portfolio link for a private profile', () => {
    render(
      <CertificateVerification
        locale="ro"
        id={ID}
        state={{ status: 'verified', certificate: { ...certificate, isProfilePublic: false } }}
      />
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Acest certificat este valid');
    expect(screen.getByText(/Nu este o certificare ISTQB/)).toBeInTheDocument();
    expect(screen.getByText('Data absolvirii')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /portofoliul/i })).toBeNull();
    expect(screen.getByRole('link', { name: 'English' })).toHaveAttribute('href', `/en/verify/${ID}`);
  });

  it('says "No certificate found" without any personal data', () => {
    const { container } = render(<CertificateVerification locale="en" id={ID} state={{ status: 'not-found' }} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No certificate found');
    expect(container.querySelector('[data-testid="certificate-holder"]')).toBeNull();
  });

  it('separates "unavailable" from "not found"', () => {
    render(<CertificateVerification locale="ro" id={ID} state={{ status: 'unavailable' }} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Verificarea nu este disponibilă acum');
  });

  it('escapes the id in its links', () => {
    render(<CertificateVerification locale="en" id={'x"><script>'} state={{ status: 'not-found' }} />);
    expect(screen.getByRole('link', { name: 'Română' })).toHaveAttribute('href', '/ro/verify/x%22%3E%3Cscript%3E');
  });

  it('uses no buttons and no header element (locale switcher and touch-target tests rely on that)', () => {
    for (const status of ['verified', 'not-found', 'unavailable'] as const) {
      const state: VerificationState = status === 'verified' ? { status, certificate } : { status };
      const { container, unmount } = render(<CertificateVerification locale="en" id={ID} state={state} />);
      expect(container.querySelectorAll('button')).toHaveLength(0);
      expect(container.querySelectorAll('header')).toHaveLength(0);
      unmount();
    }
  });

  it('page metadata: page name only and never indexed', async () => {
    for (const locale of ['en', 'ro'] as const) {
      const meta = await generateMetadata({ params: Promise.resolve({ locale, id: ID }) });
      expect(meta.title).toBe(VERIFY_PAGE_TITLE[locale]);
      expect(meta.robots).toEqual({ index: false, follow: false });
    }
  });
});
