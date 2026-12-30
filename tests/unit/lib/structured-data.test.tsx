import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import PublicLanding, { syllabusUrl } from '@/components/PublicLanding';
import {
  COURSE_WORKLOAD,
  ORGANIZATION_ID,
  ORGANIZATION_URL,
  homeStructuredData,
  serializeJsonLd,
} from '@/lib/structured-data';

type Node = Record<string, unknown>;
const graph = (locale: string) => homeStructuredData(locale)['@graph'] as Node[];
const byType = (locale: string, type: string) => graph(locale).find((n) => n['@type'] === type) as Node;

/** Every [key, value] pair with a string value, at any depth. */
function strings(value: unknown, key = ''): [string, string][] {
  if (typeof value === 'string') return [[key, value]];
  if (Array.isArray(value)) return value.flatMap((v) => strings(v, key));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => strings(v, k));
  }
  return [];
}

function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => [k, ...allKeys(v)]);
  }
  return [];
}

// Values that are identifiers or vocabulary, not text shown to the reader.
const NOT_PAGE_TEXT = new Set(['@context', '@type', '@id', 'url', 'courseWorkload', 'credentialCategory']);

describe('home page JSON-LD (Organization + Course)', () => {
  it('has one Organization and one Course; the course points to the organization', () => {
    for (const locale of ['en', 'ro']) {
      const data = homeStructuredData(locale);
      expect(data['@context']).toBe('https://schema.org');
      expect(graph(locale).map((n) => n['@type'])).toEqual(['Organization', 'Course']);
      expect(byType(locale, 'Organization')).toMatchObject({ '@id': ORGANIZATION_ID, name: 'QualiAdept' });
      expect(byType(locale, 'Course').provider).toEqual({ '@id': ORGANIZATION_ID });
    }
  });

  it('is in the language of the page', () => {
    expect(byType('en', 'Course').name).toBe('Automated Testing: TypeScript & Playwright');
    expect(byType('ro', 'Course').name).toBe('Testare Automată: TypeScript & Playwright');
    expect(byType('en', 'Course')['@id']).toBe('https://certify.qualiadept.eu#course');
    expect(byType('ro', 'Course')['@id']).toBe('https://certify.qualiadept.eu/ro#course');
    expect(byType('ro', 'Course').url).toBe(syllabusUrl('ro'));
    // Unknown locales fall back to English, like the rest of the site.
    expect(homeStructuredData('de')).toEqual(homeStructuredData('en'));
  });

  for (const locale of ['en', 'ro'] as const) {
    it(`${locale}: every text value is written on the front page`, () => {
      const { container } = render(<PublicLanding locale={locale} />);
      const pageText = (container.textContent ?? '').replace(/\s+/g, ' ').toLowerCase();
      const texts = strings(homeStructuredData(locale)).filter(([k]) => !NOT_PAGE_TEXT.has(k));
      expect(texts.length).toBeGreaterThanOrEqual(6);
      for (const [key, value] of texts) {
        expect(pageText, `${key}: ${value}`).toContain(value.toLowerCase());
      }

      // URLs: the course URL is the syllabus link on the page, the organization is that link's site.
      const hrefs = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
      expect(hrefs).toContain(byType(locale, 'Course').url);
      expect(hrefs.some((h) => h.startsWith(`${ORGANIZATION_URL}/`))).toBe(true);

      // PT50H is the page's "50 hours" / "50 de ore".
      expect(COURSE_WORKLOAD).toBe('PT50H');
      expect(pageText).toContain(locale === 'ro' ? '50 de ore' : '50 hours');
    });
  }

  it('makes no claim the page does not make: no price, offer, rating, review or language', () => {
    const forbidden = ['offers', 'price', 'priceCurrency', 'aggregateRating', 'ratingValue', 'review', 'inLanguage', 'courseMode', 'isAccessibleForFree'];
    for (const locale of ['en', 'ro']) {
      const keys = allKeys(homeStructuredData(locale));
      for (const f of forbidden) expect(keys, f).not.toContain(f);
    }
  });
});

describe('serializeJsonLd', () => {
  it('round-trips the data and leaves no character that could end the script tag', () => {
    const hostile = {
      a: '</script><script>alert(1)</script>',
      b: '<!-- x --> & "quotes"',
      c: 'line\u2028sep\u2029end',
    };
    for (const data of [hostile, homeStructuredData('en'), homeStructuredData('ro')]) {
      const out = serializeJsonLd(data);
      expect(out).not.toMatch(/[<>&\u2028\u2029]/);
      expect(JSON.parse(out)).toEqual(data);
    }
  });
});
