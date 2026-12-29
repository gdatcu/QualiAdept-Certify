import { test, expect } from '@playwright/test';

// Public certificate verification page (/verify/{id}), opened by the QR code on the PDF.
const UNKNOWN_LEARNER_ID = '00000000-0000-4000-8000-000000000000';

test.describe('Layer 3 — Certificate verification page', () => {
  test('an id without a certificate shows "No certificate found" and is never indexed', async ({ page }) => {
    const response = await page.goto(`/en/verify/${UNKNOWN_LEARNER_ID}`);
    expect(response?.status()).toBeLessThan(400);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('No certificate found');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page).toHaveTitle('QualiAdept Certify | Certificate verification');
  });

  test('works in Romanian and for a malformed id', async ({ page }) => {
    await page.goto('/ro/verify/not-a-learner-id');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Niciun certificat găsit');
    await expect(page.getByRole('link', { name: 'English' })).toHaveAttribute(
      'href',
      '/en/verify/not-a-learner-id'
    );
  });

  test('the address on the PDF (no locale prefix) opens the page', async ({ page }) => {
    await page.goto(`/verify/${UNKNOWN_LEARNER_ID}`);
    await expect(page.getByTestId('certificate-verification')).toHaveAttribute('data-status', 'not-found');
  });
});
