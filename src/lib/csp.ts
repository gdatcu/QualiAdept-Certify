/**
 * Content-Security-Policy for QualiAdept Certify, in one place.
 *
 * Pages: `src/proxy.ts` makes a fresh nonce for every page request and sends
 * `pageContentSecurityPolicy(nonce)`. Next.js reads the nonce from the request's CSP header
 * and puts it on its own inline and chunk scripts. `script-src` has no 'unsafe-inline' and,
 * in production, no 'unsafe-eval'.
 *
 * Checked 29 Dec 2026 against a nonce + 'strict-dynamic' policy without 'unsafe-eval':
 * - Next.js inline scripts (RSC payload) and chunks: nonce, then 'strict-dynamic'.
 * - Monaco 0.55.1 from cdn.jsdelivr.net (@monaco-editor/loader adds its script tags at run
 *   time) and its TypeScript worker (a blob: URL that loads its code with importScripts)
 *   work the same as with 'unsafe-eval': worker started, diagnostics shown, no fallback.
 * - Vercel Analytics / Speed Insights add their script at run time: 'strict-dynamic'.
 * - next-intl needs no script permission; @react-pdf/renderer runs only on the server.
 * - The assignment live preview (sandboxed srcdoc iframe) inherits this policy, so its
 *   inline script carries the document's nonce (`documentNonce` + `previewNonceAttribute`).
 *
 * Everything else (API routes, static files, robots.txt): `STATIC_CONTENT_SECURITY_POLICY`
 * from next.config.ts, where no inline script may run.
 *
 * `style-src` keeps 'unsafe-inline' (Monaco and Next.js add inline styles); scripts are the
 * part that matters for XSS.
 */

/** Request header that carries the page's nonce to server components. */
export const CSP_NONCE_HEADER = 'x-nonce';

/** Hosts kept only as a fallback for browsers without 'strict-dynamic' (they ignore them otherwise). */
const SCRIPT_FALLBACK_HOSTS = "'self' https://cdn.jsdelivr.net https://va.vercel-scripts.com";

const DIRECTIVES_AFTER_SCRIPT = [
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://avatars.githubusercontent.com",
  "font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com",
  "connect-src 'self' https://cdn.jsdelivr.net https://vitals.vercel-insights.com https://va.vercel-scripts.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

function policy(scriptSrc: string): string {
  return ["default-src 'self'", scriptSrc, ...DIRECTIVES_AFTER_SCRIPT].join('; ');
}

const NONCE_PATTERN = /^[A-Za-z0-9+/]{22}={0,2}$/;

/** 16 random bytes, base64 (24 characters). */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function isValidNonce(nonce: unknown): nonce is string {
  return typeof nonce === 'string' && NONCE_PATTERN.test(nonce);
}

/**
 * Policy for one page response. `dev` adds 'unsafe-eval' for `next dev` only (React Refresh
 * needs it); production never gets it.
 */
export function pageContentSecurityPolicy(
  nonce: string,
  dev: boolean = process.env.NODE_ENV === 'development'
): string {
  if (!isValidNonce(nonce)) throw new Error('Invalid CSP nonce');
  return policy(
    `script-src 'nonce-${nonce}' 'strict-dynamic' ${SCRIPT_FALLBACK_HOSTS}${dev ? " 'unsafe-eval'" : ''}`
  );
}

/** For responses the proxy doesn't handle (API routes, static files): no inline script, no eval. */
export const STATIC_CONTENT_SECURITY_POLICY = policy("script-src 'self'");

/**
 * The nonce of the policy this document was loaded with, read from its own scripts (the `nonce`
 * property survives the browser's nonce hiding). After a client-side navigation the server
 * renders with a newer nonce, but the document keeps its first policy, so a nonce passed down
 * as a prop would no longer match. `fallback` is used outside the browser.
 */
export function documentNonce(fallback?: string | null): string | null {
  if (typeof document !== 'undefined') {
    const scripts = document.getElementsByTagName('script');
    for (let i = 0; i < scripts.length; i++) {
      const nonce = scripts[i].nonce;
      if (isValidNonce(nonce)) return nonce;
    }
  }
  return isValidNonce(fallback) ? fallback : null;
}

/** ` nonce="…"` for an inline script tag written into the live preview, or '' without a valid nonce. */
export function previewNonceAttribute(nonce: string | null | undefined): string {
  return isValidNonce(nonce) ? ` nonce="${nonce}"` : '';
}
