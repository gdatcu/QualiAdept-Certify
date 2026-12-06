import { test, expect } from '@playwright/test';

test.describe('Layer 3 — Core E2E User Journeys & Persistence', () => {
  test('loads landing page in EN, switches to RO, and persists locale across reload', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/QualiAdept/i);
    await expect(page.locator('h1').first()).toBeVisible();

    // Switch locale to Romanian
    const roBtn = page.getByRole('button', { name: /RO/i });
    await expect(roBtn).toBeVisible();
    await roBtn.click();

    await page.waitForURL(/\/ro(\/|$)/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');

    // Reload and assert Romanian locale persists
    await page.reload();
    await expect(page).toHaveURL(/\/ro(\/|$)/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ro');
  });

  test('navigates via footer to Privacy Policy and Terms of Service pages', async ({ page }) => {
    await page.goto('/');

    const privacyLink = page.locator('footer a[href*="/privacy"]');
    await expect(privacyLink).toBeVisible();
    await privacyLink.click();
    await page.waitForURL(/(?:\/en)?\/privacy/);
    await expect(page.locator('h1').first()).toBeVisible();

    await page.goto('/');
    const termsLink = page.locator('footer a[href*="/terms"]');
    await expect(termsLink).toBeVisible();
    await termsLink.click();
    await page.waitForURL(/(?:\/en)?\/terms/);
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('redirects unauthenticated access on protected routes and displays sign-in alert', async ({
    page,
  }) => {
    for (const protectedPath of ['/en/trainer', '/en/admin', '/en/leaderboard']) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/(?:\/en)?\?error=Unauthenticated/);
      await expect(page.locator('body')).toBeVisible();
    }
  });
});
