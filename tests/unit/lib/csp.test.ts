import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  CSP_NONCE_HEADER,
  NEXT_GLOBAL_ERROR_STYLE_HASH,
  NEXT_NOT_FOUND_STYLE_HASH,
  STATIC_CONTENT_SECURITY_POLICY,
  createNonce,
  documentNonce,
  isValidNonce,
  nonceScriptCreatedStyles,
  pageContentSecurityPolicy,
  previewNonceAttribute,
  previewStyleNonces,
} from '@/lib/csp';

function directives(policy: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const part of policy.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) {
      expect(map.has(name), `duplicate directive ${name}`).toBe(false);
      map.set(name, values);
    }
  }
  return map;
}

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('CSP nonces', () => {
  it('are 16 random bytes in base64 and differ every time', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const n = createNonce();
      expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(isValidNonce(n)).toBe(true);
      seen.add(n);
    }
    expect(seen.size).toBe(200);
  });

  it('rejects anything that could break out of a header or an attribute', () => {
    for (const bad of ['', 'abc', '"><script>', "abc'; script-src *", 'a'.repeat(22) + '==; x', null, undefined, 42]) {
      expect(isValidNonce(bad)).toBe(false);
    }
    expect(() => pageContentSecurityPolicy("x' 'unsafe-inline", false)).toThrow();
  });
});

describe('page Content-Security-Policy (production)', () => {
  const nonce = createNonce();
  const policy = pageContentSecurityPolicy(nonce, false);
  const d = directives(policy);

  it('allows scripts only by nonce + strict-dynamic: no unsafe-inline, no unsafe-eval', () => {
    const script = d.get('script-src')!;
    expect(script).toContain(`'nonce-${nonce}'`);
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(policy).not.toContain('unsafe-eval');
  });

  it('keeps the other directives of the previous policy, plus object-src none', () => {
    expect(d.get('default-src')).toEqual(["'self'"]);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
    expect(d.get('object-src')).toEqual(["'none'"]);
    expect(d.get('base-uri')).toEqual(["'self'"]);
    expect(d.get('form-action')).toEqual(["'self'"]);
    expect(d.get('worker-src')).toEqual(["'self'", 'blob:']);
    expect(d.get('img-src')).toContain('https://avatars.githubusercontent.com');
    expect(d.get('connect-src')).toContain('https://cdn.jsdelivr.net');
    expect(d.get('style-src')).toContain('https://cdn.jsdelivr.net');
  });

  it("allows <style> elements only by nonce or the hashes of Next's 404 and global error pages, never 'unsafe-inline'", () => {
    for (const hash of [NEXT_NOT_FOUND_STYLE_HASH, NEXT_GLOBAL_ERROR_STYLE_HASH]) {
      expect(hash).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/);
    }
    expect(NEXT_GLOBAL_ERROR_STYLE_HASH).not.toBe(NEXT_NOT_FOUND_STYLE_HASH);
    for (const name of ['style-src', 'style-src-elem']) {
      const style = d.get(name)!;
      expect(style, name).toEqual([
        "'self'",
        'https://cdn.jsdelivr.net',
        'https://fonts.googleapis.com',
        `'nonce-${nonce}'`,
        NEXT_NOT_FOUND_STYLE_HASH,
        NEXT_GLOBAL_ERROR_STYLE_HASH,
      ]);
      expect(style, name).not.toContain("'unsafe-inline'");
    }
  });

  it("keeps style attributes (Monaco's rendering, the code viewer, progress bars) in style-src-attr only", () => {
    expect(d.get('style-src-attr')).toEqual(["'unsafe-inline'"]);
    const inline = policy
      .split(';')
      .map((part) => part.trim())
      .filter((part) => part.includes("'unsafe-inline'"));
    expect(inline).toEqual(["style-src-attr 'unsafe-inline'"]);
  });

  it("adds 'unsafe-eval' to script-src for next dev only", () => {
    const dev = directives(pageContentSecurityPolicy(nonce, true));
    expect(dev.get('script-src')).toContain("'unsafe-eval'");
    expect(dev.get('script-src')).not.toContain("'unsafe-inline'");
    expect(dev.get('style-src')).not.toContain("'unsafe-eval'");
  });

  it("lets next dev's injected <style> elements in (dev only)", () => {
    const dev = directives(pageContentSecurityPolicy(nonce, true));
    for (const name of ['style-src', 'style-src-elem']) {
      expect(dev.get(name), name).toContain("'unsafe-inline'");
      // A nonce or hash would make browsers ignore 'unsafe-inline'.
      expect(dev.get(name)!.filter((v) => /^'(nonce|sha256)-/.test(v)), name).toEqual([]);
    }
  });
});

describe('static Content-Security-Policy (API routes, static files)', () => {
  it("allows no inline script and no eval", () => {
    const d = directives(STATIC_CONTENT_SECURITY_POLICY);
    expect(d.get('script-src')).toEqual(["'self'"]);
    expect(d.get('default-src')).toEqual(["'self'"]);
    expect(d.get('frame-ancestors')).toEqual(["'none'"]);
  });

  it("keeps inline styles for next-auth's sign-in and error pages, which run no script", () => {
    const d = directives(STATIC_CONTENT_SECURITY_POLICY);
    expect(d.get('style-src')).toEqual([
      "'self'",
      'https://cdn.jsdelivr.net',
      'https://fonts.googleapis.com',
      "'unsafe-inline'",
    ]);
    expect(d.has('style-src-elem')).toBe(false);
    expect(STATIC_CONTENT_SECURITY_POLICY).not.toContain("'nonce-");
  });

  it('is the policy next.config.ts sends', () => {
    const src = read('next.config.ts');
    expect(src).toContain("{ key: 'Content-Security-Policy', value: STATIC_CONTENT_SECURITY_POLICY }");
    expect(src).not.toMatch(/unsafe-(inline|eval)/);
  });
});

describe('wiring', () => {
  it('the proxy sets a fresh nonce policy on the request and the response of every page', () => {
    const src = read('src/proxy.ts');
    expect(src).toContain('return withPageCsp(req, intlMiddleware);');
    expect(src).toContain('const nonce = createNonce();');
    expect(src).toContain('req.headers.set(CSP_NONCE_HEADER, nonce);');
    expect(src).toContain("req.headers.set('Content-Security-Policy', policy);");
    expect(src).toContain("res.headers.set('Content-Security-Policy', policy);");
    expect(CSP_NONCE_HEADER).toBe('x-nonce');
  });

  it('the live preview script carries the page nonce', () => {
    const page = read('src/app/[locale]/assignment/[id]/page.tsx');
    expect(page).toContain('(await headers()).get(CSP_NONCE_HEADER)');
    expect(page).toContain('cspNonce={cspNonce}');
    const ws = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    expect(ws).toContain('<script${previewNonceAttribute(documentNonce(cspNonce))}>');
    const n = createNonce();
    expect(previewNonceAttribute(n)).toBe(` nonce="${n}"`);
    expect(previewNonceAttribute(null)).toBe('');
    expect(previewNonceAttribute('"><img src=x onerror=alert(1)>')).toBe('');
  });

  it("the preview's <style> elements carry the page nonce too", () => {
    const ws = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    expect(ws).toContain('<style${previewNonceAttribute(documentNonce(cspNonce))}>');
    expect(ws).toContain('${previewStyleNonces(cleanedHtml, documentNonce(cspNonce))}');
    expect(ws).not.toMatch(/\$\{cleanedHtml\}/);
    const n = createNonce();
    expect(previewStyleNonces('<p>a</p><style>p{}</style><STYLE media="x">b{}</STYLE>', n)).toBe(
      `<p>a</p><style nonce="${n}">p{}</style><STYLE nonce="${n}" media="x">b{}</STYLE>`
    );
    // Only real <style> tags: a custom element whose name starts with "style" keeps its markup.
    expect(previewStyleNonces('<style-card>x</style-card><style>p{}</style>', n)).toBe(
      `<style-card>x</style-card><style nonce="${n}">p{}</style>`
    );
    expect(previewStyleNonces('<STYLE-CARD a="1"></STYLE-CARD><styles></styles><style\n>p{}</style><style/>', n)).toBe(
      `<STYLE-CARD a="1"></STYLE-CARD><styles></styles><style nonce="${n}"\n>p{}</style><style nonce="${n}"/>`
    );
    expect(previewStyleNonces('<style>p{}</style>', null)).toBe('<style>p{}</style>');
    expect(previewStyleNonces('<style>p{}</style>', '"><b>')).toBe('<style>p{}</style>');
  });

  it('the editor gets the nonce for its <style> elements before Monaco loads', () => {
    const ws = read('src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx');
    expect(ws).toMatch(
      /dynamic\(\s*\(\) =>\s*import\('@monaco-editor\/react'\)\.then\(\(mod\) => \{\s*nonceScriptCreatedStyles\(documentNonce\(\)\);\s*return mod;/
    );
    expect(ws.match(/import\('@monaco-editor\/react'\)/g)).toHaveLength(1);
  });

  it("the preview uses the document's own nonce, not a newer one from a client-side navigation", () => {
    const first = createNonce();
    const later = createNonce();
    const s = document.createElement('script');
    s.nonce = first;
    document.head.appendChild(s);
    try {
      expect(documentNonce(later)).toBe(first);
    } finally {
      s.remove();
    }
    expect(documentNonce(later)).toBe(later);
    expect(documentNonce('not a nonce')).toBeNull();
  });

  it("no other source file allows 'unsafe-inline' or 'unsafe-eval' scripts", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(ts|tsx|mjs|js)$/.test(e.name) && !full.endsWith(path.join('lib', 'csp.ts'))) {
          if (/'unsafe-(inline|eval)'/.test(fs.readFileSync(full, 'utf8'))) offenders.push(full);
        }
      }
    };
    walk(path.resolve(process.cwd(), 'src'));
    expect(offenders).toEqual([]);
  });
});

describe('script-created <style> elements', () => {
  it('get the nonce once installed; markup <style> elements and other tags do not', () => {
    const original = Document.prototype.createElement;
    const n = createNonce();
    try {
      expect(nonceScriptCreatedStyles(null)).toBe(false);
      expect(nonceScriptCreatedStyles('not a nonce')).toBe(false);
      expect(Document.prototype.createElement).toBe(original);

      expect(nonceScriptCreatedStyles(n)).toBe(true);
      const patched = Document.prototype.createElement;
      expect(patched).not.toBe(original);
      // A second call (another editor mount) changes nothing.
      expect(nonceScriptCreatedStyles(createNonce())).toBe(true);
      expect(Document.prototype.createElement).toBe(patched);

      const style = document.createElement('style');
      expect(style).toBeInstanceOf(HTMLStyleElement);
      expect(style.nonce).toBe(n);
      expect(document.createElement('STYLE').nonce).toBe(n);
      const div = document.createElement('div');
      expect(div.tagName).toBe('DIV');
      expect(div.nonce || '').toBe('');

      // Parsed markup (an HTML injection) never goes through createElement.
      const host = document.createElement('div');
      host.innerHTML = '<style>p{color:red}</style>';
      expect(host.querySelector('style')!.nonce).not.toBe(n);
    } finally {
      Document.prototype.createElement = original;
    }
  });
});
