import { test, expect } from '@playwright/test';

const ALLOWED_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  'cdn.jsdelivr.net',
  'avatars.githubusercontent.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'va.vercel-scripts.com',
  'vitals.vercel-insights.com',
]);

test.describe('Layer 4 — Runtime Security, Headers, XSS & Corrupted Storage Resilience', () => {
  test('emits strict HTTP security headers on live responses', async ({ request }) => {
    const response = await request.get('/');
    expect(response.status()).toBe(200);

    const headers = response.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['permissions-policy']).toBeTruthy();

    const csp = headers['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test('makes zero requests to unauthorized external hosts', async ({ page }) => {
    const unauthorizedRequests: string[] = [];

    page.on('request', (req) => {
      try {
        const url = new URL(req.url());
        if (url.protocol === 'http:' || url.protocol === 'https:') {
          if (!ALLOWED_HOSTS.has(url.hostname)) {
            unauthorizedRequests.push(req.url());
          }
        }
      } catch {
        // Ignore data:/blob:/about: non-network URLs
      }
    });

    await page.goto('/en');
    await page.waitForLoadState('networkidle');
    await page.goto('/en/privacy');
    await page.waitForLoadState('networkidle');

    expect(
      unauthorizedRequests,
      `Unauthorized external requests detected: ${unauthorizedRequests.join(', ')}`
    ).toEqual([]);
  });

  test('neutralizes XSS payloads in URL parameters without script execution', async ({ page }) => {
    const xssPayload = '<img src=x onerror="window.__xssTriggered=true">';
    await page.goto(`/en?error=${encodeURIComponent(xssPayload)}`);
    await page.waitForLoadState('networkidle');

    const triggered = await page.evaluate(
      () => (window as unknown as { __xssTriggered?: boolean }).__xssTriggered
    );
    expect(triggered).toBeUndefined();
  });

  test('survives corrupted JSON pre-seeded in localStorage with zero uncaught pageerror crashes', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.addInitScript(() => {
      window.localStorage.setItem('qualiadept_draft_mf_mod_1', '{corrupted-json:::');
      window.localStorage.setItem('qualiadept_draft_mf_1', 'undefined');
      window.localStorage.setItem('qualiadept_draft_mod_0', '[[[not-json');
    });

    await page.goto('/en');
    await page.waitForLoadState('networkidle');
    await page.reload();
    await page.waitForLoadState('networkidle');

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });
});
