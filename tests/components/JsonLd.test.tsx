import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import JsonLd from '@/components/JsonLd';
import { createNonce } from '@/lib/csp';
import { homeStructuredData } from '@/lib/structured-data';

// Server-rendered HTML, as the browser receives it (a script's text is raw: no entity decoding).
function scriptBlocks(html: string) {
  return [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => ({ attrs: m[1], text: m[2] }));
}

describe('JsonLd (server-rendered data block)', () => {
  it('writes the JSON as is, with the request nonce, and it parses back to the same data', () => {
    const nonce = createNonce();
    for (const locale of ['en', 'ro']) {
      const data = homeStructuredData(locale);
      const blocks = scriptBlocks(renderToStaticMarkup(<JsonLd data={data} nonce={nonce} />));
      expect(blocks).toHaveLength(1);
      expect(blocks[0].attrs).toContain('type="application/ld+json"');
      expect(blocks[0].attrs).toContain(`nonce="${nonce}"`);
      expect(blocks[0].text).not.toContain('&quot;');
      expect(JSON.parse(blocks[0].text)).toEqual(data);
    }
  });

  it('cannot be closed early by a value', () => {
    const data = { name: '</script><script>alert(1)</script>' };
    const html = renderToStaticMarkup(<JsonLd data={data} nonce={createNonce()} />);
    expect(scriptBlocks(html)).toHaveLength(1);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(scriptBlocks(html)[0].text)).toEqual(data);
  });

  it('drops a missing or malformed nonce instead of writing it into the attribute', () => {
    for (const bad of [null, undefined, '"><img src=x onerror=alert(1)>', 'short']) {
      const html = renderToStaticMarkup(<JsonLd data={{ a: 1 }} nonce={bad} />);
      expect(html).toBe('<script type="application/ld+json">{"a":1}</script>');
    }
  });

  it('the home page renders it with the nonce of the request, next to the public landing', () => {
    const page = fs.readFileSync(path.resolve(process.cwd(), 'src/app/[locale]/page.tsx'), 'utf8');
    expect(page).toContain('const cspNonce = session ? null : (await headers()).get(CSP_NONCE_HEADER);');
    expect(page).toContain('{!session && <JsonLd data={homeStructuredData(locale)} nonce={cspNonce} />}');
  });
});
