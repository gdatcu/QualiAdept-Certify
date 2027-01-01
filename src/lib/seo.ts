import type { Metadata, MetadataRoute } from 'next';

/**
 * Public SEO facts for certify.qualiadept.eu: page metadata, robots.txt and sitemap.xml.
 * Only the production deployment may be indexed; previews and staging send noindex and a
 * robots.txt that disallows everything.
 */
export const SITE_URL = 'https://certify.qualiadept.eu';
export const SITE_NAME = 'QualiAdept Certify';
export const LOCALES = ['en', 'ro'] as const;
export type SiteLocale = (typeof LOCALES)[number];

/** Pages listed in sitemap.xml. Pages behind sign-in and learner portfolios are not listed. */
export const PUBLIC_PATHS = ['/', '/privacy', '/terms'] as const;

/** Paths crawlers should skip: they need sign-in, an enrollment token, or are API routes. */
export const PRIVATE_PATHS = ['/trainer', '/admin', '/assignment', '/leaderboard', '/enroll'] as const;

const DESCRIPTIONS: Record<SiteLocale, string> = {
  en: 'Graded assignments for the QualiAdept PRO course "Automated Testing: TypeScript & Playwright": 20 sessions of real code, checked automatically and run in Chromium.',
  ro: 'Temele evaluate ale cursului PRO QualiAdept „Testare Automată: TypeScript & Playwright”: 20 de sesiuni de cod real, verificat automat și rulat în Chromium.',
};

export function toSiteLocale(locale: string | undefined): SiteLocale {
  return locale === 'ro' ? 'ro' : 'en';
}

/** True only for the production deployment on Vercel. */
export function isIndexable(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return vercelEnv === 'production';
}

export function siteDescription(locale: string | undefined): string {
  return DESCRIPTIONS[toSiteLocale(locale)];
}

export type OgImageText = { alt: string; course: string; facts: string };

/** Text of the social preview image (src/app/[locale]/opengraph-image.tsx); English for locale-less requests. */
const OG_IMAGE_TEXT: Record<SiteLocale, OgImageText> = {
  en: {
    alt: 'QualiAdept Certify - Automated Testing: TypeScript & Playwright',
    course: 'Automated Testing: TypeScript & Playwright',
    facts: '20 sessions - real code - graded in Chromium',
  },
  ro: {
    alt: 'QualiAdept Certify - Testare automată: TypeScript & Playwright',
    course: 'Testare automată: TypeScript & Playwright',
    facts: '20 de sesiuni - cod real - evaluat în Chromium',
  },
};

export function ogImageText(locale: string | undefined): OgImageText {
  return OG_IMAGE_TEXT[toSiteLocale(locale)];
}

/** Path for a locale with the 'as-needed' prefix: English has no prefix, Romanian uses /ro. */
export function localizedPath(locale: string | undefined, path: string = '/'): string {
  const rest = path === '/' ? '' : path;
  return toSiteLocale(locale) === 'ro' ? `/ro${rest}` : rest || '/';
}

export function absoluteUrl(locale: string | undefined, path: string = '/'): string {
  const p = localizedPath(locale, path);
  return p === '/' ? SITE_URL : `${SITE_URL}${p}`;
}

/** canonical + hreflang links for one page. */
export function pageAlternates(locale: string | undefined, path: string = '/'): NonNullable<Metadata['alternates']> {
  return {
    canonical: localizedPath(locale, path),
    languages: {
      en: localizedPath('en', path),
      ro: localizedPath('ro', path),
      'x-default': localizedPath('en', path),
    },
  };
}

/** Site-wide metadata from the [locale] layout. Pages add their own title and canonical. */
export function buildRootMetadata(locale: string | undefined, indexable: boolean = isIndexable()): Metadata {
  const l = toSiteLocale(locale);
  const description = siteDescription(l);
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: SITE_NAME,
    title: {
      default: SITE_NAME,
      template: `${SITE_NAME} | %s`,
    },
    description,
    icons: {
      icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
      shortcut: '/icon.svg',
      apple: '/icon.svg',
    },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: SITE_NAME,
      description,
      locale: l === 'ro' ? 'ro_RO' : 'en_US',
      alternateLocale: [l === 'ro' ? 'en_US' : 'ro_RO'],
    },
    twitter: {
      card: 'summary_large_image',
      title: SITE_NAME,
      description,
    },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export function buildRobots(indexable: boolean = isIndexable()): MetadataRoute.Robots {
  if (!indexable) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  const disallow = [
    '/api/',
    ...PRIVATE_PATHS,
    ...PRIVATE_PATHS.map((p) => `/ro${p}`),
    ...PRIVATE_PATHS.map((p) => `/en${p}`),
  ];
  return {
    rules: { userAgent: '*', allow: '/', disallow },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

export function buildSitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.flatMap((path) =>
    LOCALES.map((locale) => ({
      url: absoluteUrl(locale, path),
      changeFrequency: path === '/' ? ('weekly' as const) : ('yearly' as const),
      priority: path === '/' ? 1 : 0.3,
      alternates: {
        languages: {
          en: absoluteUrl('en', path),
          ro: absoluteUrl('ro', path),
        },
      },
    }))
  );
}
