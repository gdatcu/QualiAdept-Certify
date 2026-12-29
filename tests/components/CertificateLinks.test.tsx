import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import CertificateLinks, { CERTIFICATE_LINKS_TEXT } from '@/components/CertificateLinks';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

const ID = '3f2a9c1e-5b7d-4e2f-9a1b-0c4d6e8f1a2b';
const completedAt = new Date('2027-03-04T09:00:00Z');
const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

describe('CertificateLinks (portfolio + dashboard)', () => {
  it('links to the verification page and a pre-filled LinkedIn form (EN)', () => {
    render(<CertificateLinks locale="en" userId={ID} completedAt={completedAt} />);
    expect(screen.getByRole('link', { name: /Verify certificate/ })).toHaveAttribute('href', `/en/verify/${ID}`);
    const linkedIn = screen.getByRole('link', { name: /Add to LinkedIn profile/ });
    expect(linkedIn).toHaveAccessibleName(/^Add to LinkedIn profile\s*\(opens in a new tab\)$/);
    expect(linkedIn).toHaveAttribute('target', '_blank');
    expect(linkedIn).toHaveAttribute('rel', 'noopener noreferrer');
    const url = new URL(linkedIn.getAttribute('href') || '');
    expect(url.hostname).toBe('www.linkedin.com');
    expect(url.searchParams.get('certId')).toBe('CERT-2027-3F2A9C');
    expect(url.searchParams.get('certUrl')).toBe(`https://certify.qualiadept.eu/verify/${ID}`);
    expect(screen.getByTestId('certificate-links-id')).toHaveTextContent('CERT-2027-3F2A9C');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('renders Romanian text with the Romanian verify path', () => {
    render(<CertificateLinks locale="ro" userId={ID} completedAt={completedAt} />);
    expect(screen.getByRole('link', { name: /Verifică certificatul/ })).toHaveAttribute('href', `/ro/verify/${ID}`);
    expect(screen.getByRole('link', { name: /Adaugă pe profilul LinkedIn/ })).toHaveAccessibleName(
      /^Adaugă pe profilul LinkedIn\s*\(se deschide într-o filă nouă\)$/
    );
    expect(screen.getByText(/ID certificat/)).toBeInTheDocument();
  });

  it('shows only the verify link when showLinkedIn is false (visitors of a portfolio)', () => {
    render(<CertificateLinks locale="en" userId={ID} completedAt={completedAt} showLinkedIn={false} />);
    expect(screen.getByRole('link', { name: /Verify certificate/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /LinkedIn/ })).toBeNull();
  });

  it('has the same keys in both languages', () => {
    expect(Object.keys(CERTIFICATE_LINKS_TEXT.ro).sort()).toEqual(Object.keys(CERTIFICATE_LINKS_TEXT.en).sort());
  });
});

describe('Where the certificate links appear', () => {
  it('portfolio: only for a completed learner; LinkedIn only for the learner themself', () => {
    const page = read('src/app/[locale]/portfolio/[userId]/page.tsx');
    expect(page).toContain('getCompletion(user.id)');
    expect(page).toContain('{isCurriculumCompleted && certificateCompletedAt && (');
    expect(page).toContain('showLinkedIn={viewer?.id === user.id}');
  });

  it('dashboard: only in the completion banner, from the same completion rule as the PDF', () => {
    const page = read('src/app/[locale]/page.tsx');
    expect(page).toContain('userId ? loadCompletion(userId) : Promise.resolve(null)');
    expect(page).toContain('{userId && completion?.completed && completion.completedAt && (');
    expect(page).toMatch(/async function loadCompletion\(userId: string\) \{\s*try \{/);
  });
});
