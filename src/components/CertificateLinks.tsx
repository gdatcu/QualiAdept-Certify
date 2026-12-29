/**
 * Certificate links for a learner who earned the certificate (portfolio page and dashboard): the
 * public verification page /verify/{id} and LinkedIn's "Add to profile" form, pre-filled from
 * src/lib/certificate.ts (the same name, ID and date as the PDF). Text is inline per language,
 * like PublicLanding.
 *
 * Accessibility notes: links only, no <button>; the LinkedIn link opens a new tab and says so to
 * screen readers; colours keep AA contrast on the dark cards they sit on.
 */
import { certificateLinksFor } from '@/lib/certificate';

type Locale = 'en' | 'ro';

export const CERTIFICATE_LINKS_TEXT: Record<
  Locale,
  { verify: string; linkedIn: string; newTab: string; idLabel: string }
> = {
  en: {
    verify: 'Verify certificate',
    linkedIn: 'Add to LinkedIn profile',
    newTab: '(opens in a new tab)',
    idLabel: 'Certificate ID',
  },
  ro: {
    verify: 'Verifică certificatul',
    linkedIn: 'Adaugă pe profilul LinkedIn',
    newTab: '(se deschide într-o filă nouă)',
    idLabel: 'ID certificat',
  },
};

const linkBase =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors shadow-sm shrink-0';

export default function CertificateLinks({
  locale,
  userId,
  completedAt,
  showLinkedIn = true,
}: {
  locale: string | undefined;
  userId: string;
  completedAt: Date;
  /** Only the learner adds the certificate to their own LinkedIn profile; visitors only verify it. */
  showLinkedIn?: boolean;
}) {
  const l: Locale = locale === 'ro' ? 'ro' : 'en';
  const x = CERTIFICATE_LINKS_TEXT[l];
  const links = certificateLinksFor(userId, completedAt, l);

  return (
    <div className="flex flex-col gap-2" data-testid="certificate-links">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={links.verifyPath}
          className={`${linkBase} bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-200 border-emerald-700/70`}
        >
          <span aria-hidden="true">✓</span>
          <span>{x.verify}</span>
        </a>
        {showLinkedIn && (
          <a
            href={links.linkedInUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkBase} bg-blue-950/70 hover:bg-blue-900/80 text-blue-200 border-blue-700/70`}
          >
            <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.74a1.62 1.62 0 1 0 0 3.24 1.62 1.62 0 0 0 0-3.24z" />
            </svg>
            <span>{x.linkedIn}</span>{' '}
            <span className="sr-only">{x.newTab}</span>
          </a>
        )}
      </div>
      <p className="text-[11px] font-mono text-zinc-400">
        {x.idLabel}: <span className="text-zinc-200" data-testid="certificate-links-id">{links.certificateId}</span>
      </p>
    </div>
  );
}
