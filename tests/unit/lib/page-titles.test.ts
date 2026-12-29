import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const LOCALE_DIR = path.resolve(process.cwd(), 'src/app/[locale]');
const ROOT_PAGE = path.join(LOCALE_DIR, 'page.tsx');

function pages(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? pages(full) : e.name === 'page.tsx' ? [full] : [];
  });
}

/** The metadata export of a page: `export const metadata = {...}` or `generateMetadata`. */
function metadataBlock(src: string): string | null {
  const start = src.search(/export (const metadata\b|async function generateMetadata\b)/);
  if (start < 0) return null;
  const end = src.indexOf('\n}', start);
  return src.slice(start, end < 0 ? undefined : end + 2);
}

describe('Page titles: the [locale] layout adds the brand once', () => {
  const layout = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/seo.ts'), 'utf8');

  it('the layout template is "QualiAdept Certify | %s"', () => {
    expect(layout).toContain('template: `${SITE_NAME} | %s`');
  });

  const childPages = pages(LOCALE_DIR).filter((p) => p !== ROOT_PAGE);

  it('finds the child pages', () => {
    expect(childPages.length).toBeGreaterThanOrEqual(8);
  });

  for (const file of childPages) {
    const rel = path.relative(process.cwd(), file);
    it(`${rel}: title has no brand name and no " | " separator`, () => {
      const block = metadataBlock(fs.readFileSync(file, 'utf8'));
      if (!block) return;
      // { absolute: ... } opts out of the template on purpose (full title written by the page itself).
      const titles = [...block.matchAll(/title:\s*([^\n,]+)/g)].map((m) => m[1]).filter((t) => !t.includes('absolute'));
      for (const t of titles) {
        expect(t, rel).not.toMatch(/QualiAdept/);
        expect(t, rel).not.toContain(' | ');
      }
    });
  }
});
