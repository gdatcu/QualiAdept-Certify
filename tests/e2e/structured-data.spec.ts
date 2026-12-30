import { test, expect } from '@playwright/test';

// The public home page carries one JSON-LD block (Organization + Course) in its language, with
// the request's CSP nonce (src/components/JsonLd.tsx, src/lib/structured-data.ts).
const CASES = [
  { route: '/', course: 'Automated Testing: TypeScript & Playwright' },
  { route: '/ro', course: 'Testare Automată: TypeScript & Playwright' },
];

type Node = { '@type': string; name?: string };

for (const { route, course } of CASES) {
  test(`${route} has one nonced JSON-LD block with the Organization and the Course`, async ({ request }) => {
    const res = await request.get(route);
    expect(res.status()).toBe(200);
    const nonce = (res.headers()['content-security-policy'] ?? '').match(/'nonce-([A-Za-z0-9+/=]+)'/)?.[1];
    expect(nonce).toBeTruthy();

    const blocks = [...(await res.text()).matchAll(/<script([^>]*type="application\/ld\+json"[^>]*)>([\s\S]*?)<\/script>/g)];
    expect(blocks).toHaveLength(1);
    expect(blocks[0][1]).toContain(`nonce="${nonce}"`);

    const data = JSON.parse(blocks[0][2]) as { '@context': string; '@graph': Node[] };
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@graph'].map((n) => n['@type'])).toEqual(['Organization', 'Course']);
    expect(data['@graph'][1].name).toBe(course);
    // Keys, not text: course copy may mention a price in prose one day, a key would be a claim.
    const keys: string[] = [];
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.push(k); walk(x); }
    };
    walk(data);
    for (const k of ['offers', 'price', 'priceCurrency', 'aggregateRating', 'review']) expect(keys).not.toContain(k);
  });
}

test('the JSON-LD block is in the live DOM after hydration', async ({ page }) => {
  await page.goto('/ro');
  await page.waitForLoadState('networkidle');
  const texts = await page.locator('script[type="application/ld+json"]').evaluateAll((els) =>
    els.map((el) => el.textContent ?? '')
  );
  expect(texts).toHaveLength(1);
  expect(JSON.parse(texts[0])['@graph'][1].name).toBe('Testare Automată: TypeScript & Playwright');
});
