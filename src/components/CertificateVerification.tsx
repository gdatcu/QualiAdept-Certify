/**
 * Public certificate verification (/verify/{id}): what an employer sees after scanning the QR code
 * on the PDF certificate. Text is inline per language, like PublicLanding.
 *
 * Accessibility notes (see PublicLanding.tsx): links only, no <button> and no <header> element;
 * one h1 per state; inline links are underlined; text colours keep AA contrast on the page's own
 * zinc-950 background (tests/e2e/accessibility.spec.ts scans the not-found state in EN and RO).
 */
import { CERTIFICATE_COURSE_NAME, type VerificationState } from '@/lib/certificate';

type Locale = 'en' | 'ro';

interface VerifyText {
  home: string;
  otherLanguage: string;
  verifiedBadge: string;
  verifiedTitle: string;
  verifiedLead: string;
  labels: { id: string; date: string; course: string; result: string; issuer: string };
  courseNote: string;
  result: string;
  issuer: string;
  matchHint: string;
  portfolioLink: string;
  notTitle: string;
  notBody: string;
  notFoundTitle: string;
  notFoundBody: string;
  unavailableTitle: string;
  unavailableBody: string;
}

export const VERIFY_PAGE_TITLE: Record<Locale, string> = {
  en: 'Certificate verification',
  ro: 'Verificare certificat',
};

export const VERIFY_PAGE_DESCRIPTION: Record<Locale, string> = {
  en: 'Check a QualiAdept Certify certificate of achievement: holder, certificate ID and completion date.',
  ro: 'Verifică un certificat de absolvire QualiAdept Certify: titularul, ID-ul certificatului și data absolvirii.',
};

export const VERIFY_TEXT: Record<Locale, VerifyText> = {
  en: {
    home: '← QualiAdept Certify',
    otherLanguage: 'Română',
    verifiedBadge: '✓ Verified',
    verifiedTitle: 'This certificate is valid',
    verifiedLead: 'QualiAdept Certify issued a Certificate of Achievement to',
    labels: {
      id: 'Certificate ID',
      date: 'Completed on',
      course: 'Course',
      result: 'Result',
      issuer: 'Issued by',
    },
    courseNote: 'PRO course "Automated Testing: TypeScript & Playwright"',
    result: 'Passed every practical code assignment of the course at 100%, graded automatically.',
    issuer: 'QualiAdept · certify.qualiadept.eu',
    matchHint: 'Check that the name, the certificate ID and the date match the PDF you were given.',
    portfolioLink: "View the learner's portfolio",
    notTitle: 'What it is not',
    notBody:
      'It is a certificate of achievement for this course, issued by QualiAdept. It is not an ISTQB certification or an accredited exam.',
    notFoundTitle: 'No certificate found',
    notFoundBody:
      "This link doesn't match a QualiAdept Certify certificate. Check that you scanned the QR code on the PDF or copied the whole address. A certificate is issued only after every session of the course is passed at 100%.",
    unavailableTitle: 'Verification is unavailable right now',
    unavailableBody: "The certificate records can't be read at the moment. Please try again in a few minutes.",
  },
  ro: {
    home: '← QualiAdept Certify',
    otherLanguage: 'English',
    verifiedBadge: '✓ Verificat',
    verifiedTitle: 'Acest certificat este valid',
    verifiedLead: 'QualiAdept Certify a acordat un certificat de absolvire pentru',
    labels: {
      id: 'ID certificat',
      date: 'Data absolvirii',
      course: 'Curs',
      result: 'Rezultat',
      issuer: 'Emis de',
    },
    courseNote: 'cursul PRO „Testare Automată: TypeScript & Playwright”',
    result: 'A promovat la 100% toate temele practice de cod ale cursului, evaluate automat.',
    issuer: 'QualiAdept · certify.qualiadept.eu',
    matchHint: 'Verifică dacă numele, ID-ul certificatului și data coincid cu cele din PDF-ul primit.',
    portfolioLink: 'Vezi portofoliul cursantului',
    notTitle: 'Ce nu este',
    notBody:
      'Este un certificat de absolvire pentru acest curs, emis de QualiAdept. Nu este o certificare ISTQB și nici un examen acreditat.',
    notFoundTitle: 'Niciun certificat găsit',
    notFoundBody:
      'Linkul nu corespunde unui certificat QualiAdept Certify. Verifică dacă ai scanat codul QR de pe PDF sau dacă ai copiat adresa completă. Certificatul se acordă doar după ce toate sesiunile cursului sunt promovate la 100%.',
    unavailableTitle: 'Verificarea nu este disponibilă acum',
    unavailableBody: 'Datele certificatelor nu pot fi citite în acest moment. Încearcă din nou peste câteva minute.',
  },
};

export function toVerifyLocale(locale: string | undefined): Locale {
  return locale === 'ro' ? 'ro' : 'en';
}

const card = 'bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 sm:p-8';
const body = 'text-sm sm:text-base text-zinc-300 leading-relaxed';
const inlineLink = 'text-emerald-300 underline underline-offset-4 hover:text-emerald-200';

export default function CertificateVerification({
  locale,
  id,
  state,
}: {
  locale: string;
  id: string;
  state: VerificationState;
}) {
  const l = toVerifyLocale(locale);
  const other: Locale = l === 'ro' ? 'en' : 'ro';
  const x = VERIFY_TEXT[l];
  const safeId = encodeURIComponent(id);

  // Own dark background, like the portfolio page: the layout's body is not dark by itself.
  return (
    <div className="flex-1 w-full bg-zinc-950 text-zinc-100 font-sans">
      <main
        className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-6"
        data-testid="certificate-verification"
        data-status={state.status}
        lang={l}
      >
        <nav className="flex items-center justify-between gap-4 text-sm">
          <a href={l === 'ro' ? '/ro' : '/'} className={inlineLink}>
            {x.home}
          </a>
          <a href={`/${other}/verify/${safeId}`} hrefLang={other} lang={other} className={inlineLink}>
            {x.otherLanguage}
          </a>
        </nav>

        {state.status === 'verified' && (
          <>
            <section
              aria-labelledby="verify-title"
              className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/40 border border-emerald-700/60 rounded-2xl p-6 sm:p-10"
            >
              <p className="inline-flex items-center rounded-full border border-emerald-500/50 bg-emerald-950/60 px-3 py-1 text-sm font-semibold text-emerald-300">
                {x.verifiedBadge}
              </p>
              <h1 id="verify-title" className="mt-4 text-2xl sm:text-4xl font-extrabold text-zinc-50 tracking-tight">
                {x.verifiedTitle}
              </h1>
              <p className={`mt-4 ${body}`}>{x.verifiedLead}</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold text-amber-300 uppercase tracking-wide break-words" data-testid="certificate-holder">
                {state.certificate.name}
              </p>

              <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">{x.labels.id}</dt>
                  <dd className="mt-1 font-mono text-base text-zinc-50" data-testid="certificate-id">
                    {state.certificate.certificateId}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">{x.labels.date}</dt>
                  <dd className="mt-1 font-mono text-base text-zinc-50" data-testid="certificate-date">
                    {state.certificate.issueDate}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">{x.labels.course}</dt>
                  <dd className="mt-1 text-base text-zinc-50">
                    {CERTIFICATE_COURSE_NAME}
                    <span className="block text-sm text-zinc-400">{x.courseNote}</span>
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">{x.labels.result}</dt>
                  <dd className="mt-1 text-base text-zinc-50">{x.result}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wider text-zinc-400">{x.labels.issuer}</dt>
                  <dd className="mt-1 text-base text-zinc-50">{x.issuer}</dd>
                </div>
              </dl>

              <p className="mt-6 text-sm text-zinc-400">{x.matchHint}</p>
              {state.certificate.isProfilePublic && (
                <p className="mt-4">
                  <a
                    href={`${l === 'ro' ? '/ro' : '/en'}/portfolio/${encodeURIComponent(state.certificate.userId)}`}
                    className={inlineLink}
                  >
                    {x.portfolioLink}
                  </a>
                </p>
              )}
            </section>

            <section aria-labelledby="verify-not" className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-5">
              <h2 id="verify-not" className="text-sm font-bold text-amber-200">
                {x.notTitle}
              </h2>
              <p className="mt-1 text-sm text-zinc-200 leading-relaxed">{x.notBody}</p>
            </section>
          </>
        )}

        {state.status === 'not-found' && (
          <section aria-labelledby="verify-title" className={card}>
            <h1 id="verify-title" className="text-2xl sm:text-3xl font-extrabold text-zinc-50 tracking-tight">
              {x.notFoundTitle}
            </h1>
            <p className={`mt-4 ${body}`}>{x.notFoundBody}</p>
          </section>
        )}

        {state.status === 'unavailable' && (
          <section aria-labelledby="verify-title" className={card}>
            <h1 id="verify-title" className="text-2xl sm:text-3xl font-extrabold text-zinc-50 tracking-tight">
              {x.unavailableTitle}
            </h1>
            <p className={`mt-4 ${body}`}>{x.unavailableBody}</p>
          </section>
        )}
      </main>
    </div>
  );
}
