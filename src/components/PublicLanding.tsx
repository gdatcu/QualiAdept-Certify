/**
 * Public landing section for visitors who are not signed in (the home page shows it above the
 * curriculum). Explains what Certify grades, what the certificate proves and what it is not, and
 * links to the course. Text is inline per language, like the privacy and terms pages.
 *
 * Accessibility notes (tests/e2e/accessibility.spec.ts): links only, no <button> (the locale test
 * finds the RO button with /RO/i, which would also match "PRO") and no <header> element (header
 * buttons must be 44px touch targets). Inline links are underlined; text colours keep AA contrast.
 */

export const PRO_ACCESS_URL = 'https://buymeacoffee.com/qualiadept/e/605998';
export const syllabusUrl = (locale: 'en' | 'ro') =>
  `https://qualiadept.eu/${locale}/sessions/premium/typescript-playwright/syllabus.html`;

interface LandingText {
  heroTitle: string;
  heroLead: string;
  heroBody: string;
  ctaPro: string;
  ctaSyllabus: string;
  signInHint: string;
  howTitle: string;
  how: { title: string; body: string }[];
  proveTitle: string;
  proveLead: string;
  proveIntro: string;
  prove: string[];
  notTitle: string;
  notBody: string;
  portfolioTitle: string;
  portfolioBody: string;
  trainerTitle: string;
  trainerRole: string;
  trainerFacts: string[];
  trainerQuote: string;
  courseTitle: string;
  courseBody: string;
  courseLinkPro: string;
  courseLinkSyllabus: string;
  faqTitle: string;
  faq: { q: string; a: string }[];
}

const TEXT: Record<'en' | 'ro', LandingText> = {
  en: {
    heroTitle: 'QualiAdept Certify',
    heroLead: 'Proof that you can write real Playwright tests, not just that you watched a course.',
    heroBody:
      'Every assignment in the PRO course "Automated Testing: TypeScript & Playwright" is checked here automatically. Your code is read against the rules of its session, and in most Playwright sessions your tests also run in a real Chromium browser against an app built for the course.',
    ctaPro: 'Get PRO access',
    ctaSyllabus: 'See the 20-session syllabus',
    signInHint: 'Already enrolled? Sign in with GitHub at the top of the page.',
    howTitle: 'How it works',
    how: [
      {
        title: 'You write the code.',
        body: 'Each of the 20 sessions ends with an assignment: HTML and CSS first, then JavaScript and TypeScript, then Playwright: locators, assertions, Page Objects, fixtures, auth state, API mocking, reporting and a GitHub Actions pipeline.',
      },
      {
        title: 'The platform checks it.',
        body: 'Rules check what the session teaches. In the Playwright sessions that run in the browser, your spec runs in Chromium against the course Task Tracker app, and it has to pass.',
      },
      {
        title: "Shortcuts don't count.",
        body: 'Code that never runs, tests that are switched off, or a suite with too few real tests is rejected, even if it looks right.',
      },
      {
        title: 'Sessions unlock in order.',
        body: 'You move on when the previous session passes.',
      },
    ],
    proveTitle: 'What the certificate proves',
    proveLead:
      'You get the certificate only after every session passes, and a session passes only at 100%: every rule, every browser test.',
    proveIntro: 'It shows that you:',
    prove: [
      'built a web app and an end-to-end test framework for it in TypeScript and Playwright, structured with Page Objects and fixtures;',
      'tested it through the UI and with mocked APIs, including failure cases;',
      'ran it in a CI pipeline on GitHub Actions.',
    ],
    notTitle: 'What it is not',
    notBody:
      'It is a certificate of achievement for this course, issued by QualiAdept. It is not an ISTQB certification or an accredited exam.',
    portfolioTitle: 'Your work stays visible',
    portfolioBody:
      'Each learner has a public portfolio page with the sessions they passed, their scores and dates. During the course, the code itself is shown only to you, the trainers and learners who already passed that session, so nobody copies answers. After Demo Day (4 March 2027) the code is public, for employers to read.',
    trainerTitle: 'The trainer',
    trainerRole: 'George Datcu – QA automation engineer and technical interviewer',
    trainerFacts: [
      '7 years in QA automation.',
      '250+ students trained, with Romanian IT academies and in corporate programmes through Luxoft Training.',
      'Around 200 candidates interviewed for QA automation and developer roles.',
      'ISTQB Foundation, SAFe 6.0 Agilist.',
    ],
    trainerQuote:
      'The assignments are written the way I check candidates in interviews: working code, readable tests, no shortcuts.',
    courseTitle: 'The course',
    courseBody:
      '"Automated Testing: TypeScript & Playwright" – 20 live sessions, 50 hours, from manual QA to automation. You finish with a public GitHub repo: the web app, the Playwright framework and the CI pipeline.',
    courseLinkPro: 'Get PRO access (lifetime LMS access + starter kit)',
    courseLinkSyllabus: 'Syllabus',
    faqTitle: 'Short FAQ',
    faq: [
      {
        q: 'Do I need a GitHub account?',
        a: 'Yes. You sign in with GitHub, and the final sessions are about GitHub Actions.',
      },
      {
        q: 'Can I resubmit?',
        a: 'Yes, as often as you need. There is a short wait between submissions and an hourly limit.',
      },
      { q: 'Is Certify free?', a: 'It comes with the PRO course.' },
    ],
  },
  ro: {
    heroTitle: 'QualiAdept Certify',
    heroLead: 'Dovada că știi să scrii teste Playwright reale, nu doar că ai urmărit un curs.',
    heroBody:
      'Fiecare temă din cursul PRO „Testare Automată: TypeScript & Playwright” e verificată aici automat. Codul tău e verificat după regulile sesiunii, iar în majoritatea sesiunilor de Playwright testele tale rulează și într-un browser Chromium real, pe o aplicație construită pentru curs.',
    ctaPro: 'Acces PRO',
    ctaSyllabus: 'Programa celor 20 de sesiuni',
    signInHint: 'Ești deja înscris? Conectează-te cu GitHub, sus în pagină.',
    howTitle: 'Cum funcționează',
    how: [
      {
        title: 'Tu scrii codul.',
        body: 'Fiecare dintre cele 20 de sesiuni se încheie cu o temă: întâi HTML și CSS, apoi JavaScript și TypeScript, apoi Playwright: locatori, aserțiuni, Page Objects, fixtures, starea de autentificare, API mocking, raportare și un pipeline GitHub Actions.',
      },
      {
        title: 'Platforma îl verifică.',
        body: 'Regulile verifică exact ce predă sesiunea. La sesiunile de Playwright care rulează în browser, testul tău rulează în Chromium pe aplicația Task Tracker a cursului și trebuie să treacă.',
      },
      {
        title: 'Scurtăturile nu contează.',
        body: 'Codul care nu rulează niciodată, testele dezactivate sau o suită cu prea puține teste reale sunt respinse, chiar dacă par corecte.',
      },
      {
        title: 'Sesiunile se deblochează în ordine.',
        body: 'Treci mai departe când sesiunea anterioară e promovată.',
      },
    ],
    proveTitle: 'Ce dovedește certificatul',
    proveLead:
      'Primești certificatul doar după ce toate sesiunile sunt promovate, iar o sesiune e promovată doar la 100%: toate regulile, toate testele din browser.',
    proveIntro: 'Arată că:',
    prove: [
      'ai construit o aplicație web și un framework de teste end-to-end pentru ea, în TypeScript și Playwright, structurat cu Page Objects și fixtures;',
      'ai testat-o prin interfață și cu API-uri simulate, inclusiv cazurile de eroare;',
      'l-ai rulat într-un pipeline CI pe GitHub Actions.',
    ],
    notTitle: 'Ce nu este',
    notBody:
      'Este un certificat de absolvire pentru acest curs, emis de QualiAdept. Nu este o certificare ISTQB și nici un examen acreditat.',
    portfolioTitle: 'Munca ta rămâne vizibilă',
    portfolioBody:
      'Fiecare cursant are o pagină de portofoliu publică, cu sesiunile promovate, scorurile și datele. Pe durata cursului, codul propriu-zis îl vezi doar tu, trainerii și colegii care au promovat deja sesiunea respectivă, ca să nu se copieze rezolvări. După Demo Day (4 martie 2027) codul devine public, ca să-l poată citi angajatorii.',
    trainerTitle: 'Trainerul',
    trainerRole: 'George Datcu – inginer QA automation și intervievator tehnic',
    trainerFacts: [
      '7 ani în QA automation.',
      'Peste 250 de cursanți pregătiți, împreună cu academii IT din România și în programe corporate prin Luxoft Training.',
      'În jur de 200 de candidați intervievați pentru roluri de QA automation și dezvoltare software.',
      'ISTQB Foundation, SAFe 6.0 Agilist.',
    ],
    trainerQuote:
      'Temele sunt scrise așa cum verific candidații la interviuri: cod care merge, teste ușor de citit, fără scurtături.',
    courseTitle: 'Cursul',
    courseBody:
      '„Testare Automată: TypeScript & Playwright” – 20 de sesiuni live, 50 de ore, de la QA manual la automatizare. La final ai un repo public pe GitHub: aplicația web, framework-ul Playwright și pipeline-ul CI.',
    courseLinkPro: 'Acces PRO (acces pe viață la LMS + starter kit)',
    courseLinkSyllabus: 'Programa',
    faqTitle: 'Întrebări scurte',
    faq: [
      {
        q: 'Am nevoie de cont GitHub?',
        a: 'Da. Te conectezi cu GitHub, iar ultimele sesiuni sunt despre GitHub Actions.',
      },
      {
        q: 'Pot retrimite tema?',
        a: 'Da, de câte ori ai nevoie. Există o scurtă pauză între trimiteri și o limită pe oră.',
      },
      { q: 'Certify e gratuit?', a: 'Vine împreună cu cursul PRO.' },
    ],
  },
};

const card = 'bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 sm:p-8';
const h2 = 'text-xl sm:text-2xl font-bold text-zinc-50 tracking-tight';
const body = 'text-sm sm:text-base text-zinc-300 leading-relaxed';
const inlineLink = 'text-emerald-300 underline underline-offset-4 hover:text-emerald-200';

export default function PublicLanding({ locale }: { locale: string }) {
  const l: 'en' | 'ro' = locale === 'ro' ? 'ro' : 'en';
  const x = TEXT[l];

  return (
    <div className="flex flex-col gap-6 sm:gap-8" data-testid="public-landing" lang={l}>
      <section
        aria-labelledby="landing-title"
        className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/40 border border-zinc-800 rounded-2xl p-6 sm:p-10"
      >
        <h1 id="landing-title" className="text-3xl sm:text-5xl font-extrabold text-zinc-50 tracking-tight">
          {x.heroTitle}
        </h1>
        <p className="mt-4 text-lg sm:text-2xl font-semibold text-emerald-300 max-w-3xl">{x.heroLead}</p>
        <p className={`mt-4 max-w-3xl ${body}`}>{x.heroBody}</p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <a
            href={PRO_ACCESS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold hover:bg-emerald-400 transition-colors"
          >
            {x.ctaPro}
          </a>
          <a
            href={syllabusUrl(l)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center min-h-11 px-5 py-2.5 rounded-xl border border-zinc-600 text-zinc-100 font-semibold hover:border-emerald-400 hover:text-emerald-200 transition-colors"
          >
            {x.ctaSyllabus}
          </a>
        </div>
        <p className="mt-4 text-sm text-zinc-400">{x.signInHint}</p>
      </section>

      <section aria-labelledby="landing-how" className={card}>
        <h2 id="landing-how" className={h2}>
          {x.howTitle}
        </h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2">
          {x.how.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="h-8 w-8 shrink-0 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold flex items-center justify-center"
              >
                {i + 1}
              </span>
              <p className={body}>
                <strong className="text-zinc-50">{step.title}</strong> {step.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="landing-prove" className={card}>
        <h2 id="landing-prove" className={h2}>
          {x.proveTitle}
        </h2>
        <p className={`mt-4 ${body}`}>{x.proveLead}</p>
        <p className={`mt-3 ${body}`}>{x.proveIntro}</p>
        <ul className={`mt-2 list-disc pl-6 space-y-1 ${body}`}>
          {x.prove.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-950/30 p-4">
          <h3 className="text-sm font-bold text-amber-200">{x.notTitle}</h3>
          <p className="mt-1 text-sm text-zinc-200 leading-relaxed">{x.notBody}</p>
        </div>
      </section>

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-2">
        <section aria-labelledby="landing-portfolio" className={card}>
          <h2 id="landing-portfolio" className={h2}>
            {x.portfolioTitle}
          </h2>
          <p className={`mt-4 ${body}`}>{x.portfolioBody}</p>
        </section>

        <section aria-labelledby="landing-trainer" className={card}>
          <h2 id="landing-trainer" className={h2}>
            {x.trainerTitle}
          </h2>
          <p className="mt-4 text-base font-semibold text-zinc-50">{x.trainerRole}</p>
          <ul className={`mt-2 list-disc pl-6 space-y-1 ${body}`}>
            {x.trainerFacts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <p className="mt-4 border-l-2 border-emerald-500/60 pl-4 text-sm sm:text-base italic text-zinc-300 leading-relaxed">
            {x.trainerQuote}
          </p>
        </section>
      </div>

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-2">
        <section aria-labelledby="landing-course" className={card}>
          <h2 id="landing-course" className={h2}>
            {x.courseTitle}
          </h2>
          <p className={`mt-4 ${body}`}>{x.courseBody}</p>
          <p className={`mt-4 ${body}`}>
            <a href={PRO_ACCESS_URL} target="_blank" rel="noopener noreferrer" className={inlineLink}>
              {x.courseLinkPro}
            </a>
            {' · '}
            <a href={syllabusUrl(l)} target="_blank" rel="noopener noreferrer" className={inlineLink}>
              {x.courseLinkSyllabus}
            </a>
          </p>
        </section>

        <section aria-labelledby="landing-faq" className={card}>
          <h2 id="landing-faq" className={h2}>
            {x.faqTitle}
          </h2>
          <dl className="mt-4 space-y-3">
            {x.faq.map((item) => (
              <div key={item.q}>
                <dt className="text-sm sm:text-base font-semibold text-zinc-50">{item.q}</dt>
                <dd className="text-sm sm:text-base text-zinc-300 leading-relaxed">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
