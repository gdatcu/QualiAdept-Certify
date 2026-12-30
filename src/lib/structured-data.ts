/**
 * JSON-LD structured data (schema.org) for the public home page: who issues the certificate
 * (Organization) and the course it belongs to (Course), in the page's language.
 *
 * Every fact here is on the front page itself (`src/components/PublicLanding.tsx`), and
 * `tests/unit/lib/structured-data.test.tsx` checks each text value against the rendered page.
 * Nothing that the page doesn't say: no price, offer, rating, review, language of instruction or
 * course mode. Change the page first, then this file.
 */
import { absoluteUrl, toSiteLocale, type SiteLocale } from '@/lib/seo';
import { syllabusUrl } from '@/components/PublicLanding';

/** QualiAdept issues the certificate (front page: "issued by QualiAdept"); its site hosts the syllabus. */
export const ORGANIZATION_NAME = 'QualiAdept';
export const ORGANIZATION_URL = 'https://qualiadept.eu';
export const ORGANIZATION_ID = `${ORGANIZATION_URL}/#organization`;

interface CourseFacts {
  name: string;
  description: string;
  credential: string;
  instructorJobTitle: string;
}

/** Text taken word for word from the front page in each language. */
const COURSE: Record<SiteLocale, CourseFacts> = {
  en: {
    name: 'Automated Testing: TypeScript & Playwright',
    description:
      '20 live sessions, 50 hours, from manual QA to automation. You finish with a public GitHub repo: the web app, the Playwright framework and the CI pipeline.',
    credential: 'certificate of achievement',
    instructorJobTitle: 'QA automation engineer and technical interviewer',
  },
  ro: {
    name: 'Testare Automată: TypeScript & Playwright',
    description:
      '20 de sesiuni live, 50 de ore, de la QA manual la automatizare. La final ai un repo public pe GitHub: aplicația web, framework-ul Playwright și pipeline-ul CI.',
    credential: 'certificat de absolvire',
    instructorJobTitle: 'inginer QA automation și intervievator tehnic',
  },
};

/** "50 hours" / "50 de ore" on the front page, as an ISO 8601 duration. */
export const COURSE_WORKLOAD = 'PT50H';
export const INSTRUCTOR_NAME = 'George Datcu';

export function homeStructuredData(locale: string | undefined) {
  const l = toSiteLocale(locale);
  const c = COURSE[l];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: ORGANIZATION_NAME,
        url: ORGANIZATION_URL,
      },
      {
        '@type': 'Course',
        '@id': `${absoluteUrl(l, '/')}#course`,
        name: c.name,
        description: c.description,
        url: syllabusUrl(l),
        provider: { '@id': ORGANIZATION_ID },
        educationalCredentialAwarded: {
          '@type': 'EducationalOccupationalCredential',
          name: c.credential,
          credentialCategory: 'certificate',
        },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseWorkload: COURSE_WORKLOAD,
          instructor: {
            '@type': 'Person',
            name: INSTRUCTOR_NAME,
            jobTitle: c.instructorJobTitle,
          },
        },
      },
    ],
  };
}

/**
 * JSON for the JSON-LD script block (`src/components/JsonLd.tsx`). `<`, `>` and `&` become JSON unicode
 * escapes, so no value can close the tag or open a comment, and U+2028/U+2029 are escaped too.
 * The result parses back to the same data.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
