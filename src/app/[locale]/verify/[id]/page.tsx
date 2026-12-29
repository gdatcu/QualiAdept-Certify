import type { Metadata } from 'next';
import CertificateVerification, {
  VERIFY_PAGE_DESCRIPTION,
  VERIFY_PAGE_TITLE,
  toVerifyLocale,
} from '@/components/CertificateVerification';
import { loadVerificationState } from '@/lib/certificate';

// Public certificate verification: the PDF's QR code opens /verify/<learner id>.
// No sign-in needed and none is read, so the page also works where auth is not configured.
export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

// The [locale] layout adds the brand ("QualiAdept Certify | %s"), so the title here is the page name only.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const l = toVerifyLocale(locale);
  return {
    title: VERIFY_PAGE_TITLE[l],
    description: VERIFY_PAGE_DESCRIPTION[l],
    // Holds a person's name: never in search results, on any deployment.
    robots: { index: false, follow: false },
  };
}

export default async function VerifyCertificatePage({ params }: PageProps) {
  const { locale, id } = await params;
  const state = await loadVerificationState(id);
  return <CertificateVerification locale={locale} id={id} state={state} />;
}
