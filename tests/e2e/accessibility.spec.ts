import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// An id no learner has: the verification page shows its "No certificate found" state.
const UNKNOWN_LEARNER_ID = '00000000-0000-4000-8000-000000000000';
const PUBLIC_ROUTES = [
  '/en',
  '/ro',
  '/en/privacy',
  '/en/terms',
  `/en/verify/${UNKNOWN_LEARNER_ID}`,
  `/ro/verify/${UNKNOWN_LEARNER_ID}`,
  '/en/no-such-page',
];

test.describe('Layer 3 — WCAG 2.0/2.1 AA Accessibility & Mobile Ergonomics', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`has zero critical or serious WCAG AA violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      // Wait for any CSS color transitions to settle before axe contrast audit
      await page.waitForTimeout(300);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();

      const blockingViolations = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );

      expect(
        blockingViolations,
        `Accessibility violations on ${route}:\n${JSON.stringify(
          blockingViolations.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.map((n) => n.html),
          })),
          null,
          2
        )}`
      ).toEqual([]);
    });
  }

  test('viewport meta tag never disables user zoom (no user-scalable=no or maximum-scale=1)', async ({
    page,
  }) => {
    await page.goto('/en');
    const viewportContent = await page
      .locator('meta[name="viewport"]')
      .first()
      .getAttribute('content');

    expect(viewportContent).toBeTruthy();
    expect(viewportContent?.toLowerCase()).not.toContain('user-scalable=no');
    expect(viewportContent?.toLowerCase()).not.toMatch(/maximum-scale\s*=\s*1(\.0)?(\s|,|$)/);
  });

  test('primary header navigation controls meet accessible touch target dimensions', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const headerButtons = page.locator('header button').filter({ visible: true });
    const count = await headerButtons.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const box = await headerButtons.nth(i).boundingBox();
      expect(box).not.toBeNull();
      if (box) {
        expect(box.width, `Header button #${i} width too small`).toBeGreaterThanOrEqual(44);
        expect(box.height, `Header button #${i} height too small`).toBeGreaterThanOrEqual(44);
      }
    }
  });
});
