import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

// Pages get a per-request nonce policy from src/proxy.ts (src/lib/csp.ts); everything else
// keeps the static policy from next.config.ts.
const UNKNOWN_LEARNER_ID = '00000000-0000-4000-8000-000000000000';
const PAGES = ['/', '/ro', '/en/privacy', '/ro/terms', `/en/verify/${UNKNOWN_LEARNER_ID}`];

function scriptSrc(csp: string): string {
  return (
    csp
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('script-src ')) ?? ''
  );
}

/** The values of one directive, e.g. directive(csp, 'style-src-elem'). */
function directive(csp: string, name: string): string[] {
  const part = csp
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

/** Style policy (src/lib/csp.ts): <style> elements by nonce only, style attributes allowed. */
function expectStrictStyles(csp: string, nonce: string) {
  for (const name of ['style-src', 'style-src-elem']) {
    const values = directive(csp, name);
    expect(values, name).toContain(`'nonce-${nonce}'`);
    expect(values, name).not.toContain("'unsafe-inline'");
  }
  expect(directive(csp, 'style-src-attr')).toEqual(["'unsafe-inline'"]);
}

/** The CSP hash source of one inline <style>'s text. */
function styleHash(css: string): string {
  return `'sha256-${createHash('sha256').update(css, 'utf8').digest('base64')}'`;
}

/** The text of every <style> element in an HTML document. */
function inlineStyles(html: string): string[] {
  return [...html.matchAll(/<style(?=[\s>/])[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
}

function nonceOf(csp: string): string | null {
  return scriptSrc(csp).match(/'nonce-([A-Za-z0-9+/=]+)'/)?.[1] ?? null;
}

test.describe('Layer 4 — Content-Security-Policy: nonce scripts and style elements, no unsafe-inline or unsafe-eval', () => {
  for (const route of PAGES) {
    test(`${route} sends one nonce policy and every script tag carries the nonce`, async ({ request }) => {
      const res = await request.get(route);
      const cspHeaders = res
        .headersArray()
        .filter((h) => h.name.toLowerCase() === 'content-security-policy');
      expect(cspHeaders, 'exactly one CSP header').toHaveLength(1);

      const csp = cspHeaders[0].value;
      const script = scriptSrc(csp);
      const nonce = nonceOf(csp);
      expect(nonce, script).not.toBeNull();
      expect(script).toContain("'strict-dynamic'");
      expect(script).not.toContain("'unsafe-inline'");
      expect(script).not.toContain("'unsafe-eval'");
      expect(csp).toContain("frame-ancestors 'none'");

      const html = await res.text();
      const tags = html.match(/<script\b[^>]*>/gi) ?? [];
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual([]);

      expectStrictStyles(csp, nonce!);
      const styleTags = html.match(/<style(?=[\s>/])[^>]*>/gi) ?? [];
      expect(styleTags.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual([]);
    });
  }

  test('unknown paths keep a real 404 under the nonce policy', async ({ request }) => {
    // Next.js serves its built-in 404, prerendered at build time, so its scripts have no nonce and
    // the browser blocks them. That page is plain text without links or controls, so nothing is
    // lost, and it keeps the 404 status (a not-found page inside [locale] would stream a 200).
    const res = await request.get('/en/no-such-page');
    expect(res.status()).toBe(404);
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(nonceOf(csp)).not.toBeNull();
    expect(scriptSrc(csp)).not.toMatch(/unsafe-(inline|eval)/);
    const html = await res.text();
    expect(html).toContain('This page could not be found');

    // Its inline <style> is allowed by hash (NEXT_NOT_FOUND_STYLE_HASH); a Next.js update that
    // changes it fails here.
    expectStrictStyles(csp, nonceOf(csp)!);
    const styles = inlineStyles(html);
    expect(styles.length).toBeGreaterThan(0);
    for (const css of styles) {
      expect(directive(csp, 'style-src-elem'), css.slice(0, 60)).toContain(styleHash(css));
    }
  });

  test("Next's built-in global error page keeps its inline <style> under the page policy", async ({ request }) => {
    // Shown when the root layout itself fails, so no request can reach it on purpose. It is
    // prerendered at build time without a nonce; read the build output `next start` serves. Its
    // <style> is allowed by hash (NEXT_GLOBAL_ERROR_STYLE_HASH); a Next.js update that changes it
    // fails here.
    const file = path.join(process.cwd(), '.next', 'server', 'app', '_global-error.html');
    expect(fs.existsSync(file), `${file} (built by npm run build)`).toBe(true);
    const styles = inlineStyles(fs.readFileSync(file, 'utf8'));
    expect(styles.length).toBeGreaterThan(0);

    const csp = (await request.get('/')).headers()['content-security-policy'] ?? '';
    expectStrictStyles(csp, nonceOf(csp)!);
    for (const css of styles) {
      expect(directive(csp, 'style-src-elem'), css.slice(0, 60)).toContain(styleHash(css));
    }
  });

  test('the nonce changes on every request', async ({ request }) => {
    const nonces = new Set<string | null>();
    for (let i = 0; i < 3; i++) {
      const res = await request.get('/');
      nonces.add(nonceOf(res.headers()['content-security-policy'] ?? ''));
    }
    expect(nonces.has(null)).toBe(false);
    expect(nonces.size).toBe(3);
  });

  test('non-page responses keep the static policy with no inline scripts', async ({ request }) => {
    for (const route of ['/robots.txt', '/sitemap.xml']) {
      const res = await request.get(route);
      expect(res.status(), route).toBe(200);
      const csp = res.headers()['content-security-policy'] ?? '';
      expect(scriptSrc(csp), route).toBe("script-src 'self'");
      expect(csp, route).not.toMatch(/unsafe-eval/);
      // next-auth's sign-in and error pages (/api/auth/*) need inline styles; no nonce here.
      expect(directive(csp, 'style-src'), route).toContain("'unsafe-inline'");
    }
    // An API route that passes through src/proxy.ts but returns before the page branch.
    const api = await request.get('/api/validate/static');
    expect(api.status()).toBe(401);
    expect(scriptSrc(api.headers()['content-security-policy'] ?? '')).toBe("script-src 'self'");
  });

  test('pages run with zero CSP violations and still hydrate', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __cspViolations: string[] };
      w.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        w.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`);
      });
    });
    const consoleCsp: string[] = [];
    page.on('console', (msg) => {
      if (/Content Security Policy/i.test(msg.text())) consoleCsp.push(msg.text());
    });
    const violations: string[] = [];
    const collect = async () => {
      violations.push(
        ...(await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations))
      );
    };

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await collect();

    // A client-side locale switch only works once React has hydrated (its scripts ran).
    await page.getByRole('button', { name: /RO/i }).click();
    await page.waitForURL(/\/ro(\/|$)/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
    await page.waitForLoadState('networkidle');
    await collect();

    for (const route of ['/en/privacy', `/ro/verify/${UNKNOWN_LEARNER_ID}`]) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await collect();
    }

    expect([...violations, ...consoleCsp]).toEqual([]);
  });
});
