import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PublicLanding, { PRO_ACCESS_URL, syllabusUrl } from '@/components/PublicLanding';

describe('PublicLanding (home page for visitors who are not signed in)', () => {
  it('renders the English page with one h1, the honest label and the course links', () => {
    const { container } = render(<PublicLanding locale="en" />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('QualiAdept Certify');
    expect(screen.getByText(/not an ISTQB certification or an accredited exam/)).toBeInTheDocument();
    expect(screen.getByText(/only at 100%/)).toBeInTheDocument();
    const pro = screen.getAllByRole('link', { name: /PRO access/ });
    expect(pro.length).toBeGreaterThanOrEqual(1);
    for (const a of pro) {
      expect(a).toHaveAttribute('href', PRO_ACCESS_URL);
      expect(a).toHaveAttribute('rel', expect.stringContaining('noopener'));
    }
    expect(container.querySelector(`a[href="${syllabusUrl('en')}"]`)).not.toBeNull();
  });

  it('renders Romanian text and the Romanian syllabus for locale ro', () => {
    const { container } = render(<PublicLanding locale="ro" />);
    expect(screen.getByText(/Nu este o certificare ISTQB/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Ce dovedește certificatul' })).toBeInTheDocument();
    expect(container.querySelector(`a[href="${syllabusUrl('ro')}"]`)).not.toBeNull();
  });

  it('uses no buttons and no header element (locale switcher and touch-target tests rely on that)', () => {
    for (const locale of ['en', 'ro']) {
      const { container, unmount } = render(<PublicLanding locale={locale} />);
      expect(container.querySelectorAll('button')).toHaveLength(0);
      expect(container.querySelectorAll('header')).toHaveLength(0);
      unmount();
    }
  });
});
