import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  SITE_URL,
  PRIVATE_PATHS,
  absoluteUrl,
  buildRobots,
  buildRootMetadata,
  buildSitemap,
  isIndexable,
  localizedPath,
  ogImageText,
  pageAlternates,
  siteDescription,
} from '@/lib/seo';

describe('SEO: robots.txt', () => {
  it('lets crawlers in on production, keeps signed-in pages and the API out, and points to the sitemap', () => {
    const r = buildRobots(true);
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule.allow).toBe('/');
    const disallow = rule.disallow as string[];
    for (const p of ['/api/', '/trainer', '/ro/trainer', '/admin', '/assignment', '/ro/assignment', '/leaderboard', '/enroll']) {
      expect(disallow).toContain(p);
    }
    expect(disallow).not.toContain('/');
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it('blocks everything on previews, staging and local builds', () => {
    expect(buildRobots(false)).toEqual({ rules: { userAgent: '*', disallow: '/' } });
    expect(isIndexable('production')).toBe(true);
    for (const env of ['preview', 'development', undefined]) expect(isIndexable(env)).toBe(false);
  });
});

describe('SEO: sitemap.xml', () => {
  const entries = buildSitemap();

  it('lists the public pages in both languages, with absolute production URLs and hreflang links', () => {
    expect(entries.map((e) => e.url)).toEqual([
      SITE_URL,
      `${SITE_URL}/ro`,
      `${SITE_URL}/privacy`,
      `${SITE_URL}/ro/privacy`,
      `${SITE_URL}/terms`,
      `${SITE_URL}/ro/terms`,
    ]);
    for (const e of entries) {
      expect(e.alternates?.languages).toEqual(
        expect.objectContaining({ en: expect.stringMatching(/^https:\/\/certify\.qualiadept\.eu/), ro: expect.stringContaining('/ro') })
      );
    }
  });

  it('never lists signed-in pages or learner portfolios', () => {
    for (const e of entries) {
      for (const p of [...PRIVATE_PATHS, '/portfolio', '/api']) expect(e.url).not.toContain(p);
    }
  });
});

describe('SEO: page metadata', () => {
  it('builds locale paths for the as-needed prefix', () => {
    expect(localizedPath('en', '/')).toBe('/');
    expect(localizedPath('ro', '/')).toBe('/ro');
    expect(localizedPath('ro', '/terms')).toBe('/ro/terms');
    expect(absoluteUrl('en', '/privacy')).toBe(`${SITE_URL}/privacy`);
    expect(pageAlternates('ro', '/')).toEqual({ canonical: '/ro', languages: { en: '/', ro: '/ro', 'x-default': '/' } });
  });

  it('has a description, Open Graph and Twitter tags in each language, and noindex outside production', () => {
    const en = buildRootMetadata('en', true);
    const ro = buildRootMetadata('ro', true);
    expect(en.metadataBase?.toString()).toBe(`${SITE_URL}/`);
    expect(siteDescription('en')).toContain('TypeScript & Playwright');
    expect(siteDescription('ro')).toContain('Testare Automată');
    expect(en.description).not.toBe(ro.description);
    expect(en.openGraph).toMatchObject({ type: 'website', siteName: 'QualiAdept Certify', locale: 'en_US' });
    expect(ro.openGraph).toMatchObject({ locale: 'ro_RO' });
    expect(en.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(en.robots).toEqual({ index: true, follow: true });
    expect(buildRootMetadata('en', false).robots).toEqual({ index: false, follow: false });
  });
});

describe('SEO: robots.txt and sitemap.xml bypass the locale middleware', () => {
  it('the proxy matcher skips any path with a dot', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/proxy.ts'), 'utf8');
    const m = src.match(/matcher:\s*\[\s*'([^']+)'/);
    expect(m).not.toBeNull();
    const re = new RegExp(`^${m![1].replace(/\\\\/g, '\\')}$`);
    expect(re.test('/robots.txt')).toBe(false);
    expect(re.test('/sitemap.xml')).toBe(false);
    expect(re.test('/ro/privacy')).toBe(true);
  });
});

describe('SEO: social preview image', () => {
  it('is in the page language: English for / and locale-less requests, Romanian with diacritics for /ro', () => {
    expect(ogImageText('en')).toEqual({
      alt: 'QualiAdept Certify - Automated Testing: TypeScript & Playwright',
      course: 'Automated Testing: TypeScript & Playwright',
      facts: '20 sessions - real code - graded in Chromium',
    });
    expect(ogImageText(undefined)).toEqual(ogImageText('en'));
    expect(ogImageText('ro')).toEqual({
      alt: 'QualiAdept Certify - Testare automată: TypeScript & Playwright',
      course: 'Testare automată: TypeScript & Playwright',
      facts: '20 de sesiuni - cod real - evaluat în Chromium',
    });
  });

  it('uses only ASCII and the Romanian letters the bundled Roboto has (certificate-fonts.test.ts)', () => {
    const romanian = 'ĂăÂâÎîȘșȚț';
    for (const locale of ['en', 'ro']) {
      const text = Object.values(ogImageText(locale)).join('');
      expect([...text].filter((ch) => ch > '~' && !romanian.includes(ch)), locale).toEqual([]);
    }
  });

  it('draws the text with Roboto from public/fonts and gives each language its own alt text', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/app/[locale]/opengraph-image.tsx'), 'utf8');
    expect(src).toContain("path.join(process.cwd(), 'public', 'fonts', 'Roboto-Regular.ttf')");
    expect(src).toContain("fonts: [{ name: 'Roboto', data: roboto, style: 'normal', weight: 400 }]");
    expect(src).toContain("fontFamily: 'Roboto'");
    expect(src).toContain('alt: ogImageText(locale).alt');
    expect(src).not.toMatch(/export const alt\b/);
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/fonts/Roboto-Regular.ttf'))).toBe(true);
  });
});
