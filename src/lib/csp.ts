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
 * Styles (checked 30 Dec 2026 on production, with the policy below added as a meta policy):
 * - Next.js serves CSS as <link> files from 'self'. No page renders a <style> element except
 *   two built-in Next pages that are prerendered, so without a nonce: the 404 and the global
 *   error page (shown when the root layout itself fails). Each has one fixed <style>, allowed
 *   by hash (`NEXT_NOT_FOUND_STYLE_HASH`, `NEXT_GLOBAL_ERROR_STYLE_HASH`; tests/e2e/csp.spec.ts
 *   fails if Next changes either).
 * - Monaco adds its theme and decoration <style> elements at run time and has no nonce option:
 *   `nonceScriptCreatedStyles` gives them the document's nonce before the editor loads.
 *   Without it the editor draws nothing (blocked theme, 5 px high).
 * - The live preview writes the learner's CSS into <style> elements that carry the nonce
 *   (`previewNonceAttribute`, `previewStyleNonces`).
 * - Style *attributes* stay allowed, in `style-src-attr` only: Monaco draws its lines,
 *   selections and cursor as HTML with style="top:…px" (155 blocked on one workspace
 *   without it), the portfolio code viewer colours each token with a style attribute
 *   (4,870 on one portfolio) and progress bars set their width. They are generated values,
 *   so hashes can't list them, and an attribute can't load anything img-src/font-src block.
 * - `style-src` repeats `style-src-elem` for browsers without the -elem/-attr directives
 *   (none that Next.js 16 supports).
 * So an injected <style> or a stylesheet from another host is blocked on every page.
 *
 * Everything else (API routes, static files, robots.txt): `STATIC_CONTENT_SECURITY_POLICY`
 * from next.config.ts, where no inline script may run. Its `style-src` keeps 'unsafe-inline':
 * next-auth's own sign-in and error pages (/api/auth/*) use an inline <style> and run no script.
 */

/** Request header that carries the page's nonce to server components. */
export const CSP_NONCE_HEADER = 'x-nonce';

/** Hosts kept only as a fallback for browsers without 'strict-dynamic' (they ignore them otherwise). */
const SCRIPT_FALLBACK_HOSTS = "'self' https://cdn.jsdelivr.net https://va.vercel-scripts.com";

/** Where stylesheets may come from (Monaco's CSS is on cdn.jsdelivr.net). */
const STYLE_HOSTS = "'self' https://cdn.jsdelivr.net https://fonts.googleapis.com";

/**
 * SHA-256 of the one inline <style> of Next.js's built-in 404 page (Next 16.5), which is
 * prerendered and so has no nonce. tests/e2e/csp.spec.ts checks it against the real page.
 */
export const NEXT_NOT_FOUND_STYLE_HASH = "'sha256-Z5XTK23DFuEMs0PwnyZDO9SWxemQ5HxcpVaBNuUJyWY='";

/**
 * SHA-256 of the one inline <style> of Next.js's built-in global error page (Next 16.5:
 * `errorThemeCss` in next/dist/client/components/builtin/error-styles.js), shown when the root
 * layout fails. It is prerendered (`.next/server/app/_global-error.html`), so it has no nonce.
 * tests/e2e/csp.spec.ts checks it against that build output.
 */
export const NEXT_GLOBAL_ERROR_STYLE_HASH = "'sha256-Wwucq8eX2r0YFymkQhDXm5hN0+FfSvI3s4JSSaqa4iw='";

const DIRECTIVES_AFTER_STYLE = [
  "img-src 'self' data: blob: https://avatars.githubusercontent.com",
  "font-src 'self' data: https://cdn.jsdelivr.net https://fonts.gstatic.com",
  "connect-src 'self' https://cdn.jsdelivr.net https://vitals.vercel-insights.com https://va.vercel-scripts.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

function policy(scriptSrc: string, styleDirectives: string[]): string {
  return ["default-src 'self'", scriptSrc, ...styleDirectives, ...DIRECTIVES_AFTER_STYLE].join('; ');
}

/** Pages: <style> elements only with the nonce (or the two Next page hashes); style attributes allowed. */
function pageStyleDirectives(nonce: string, dev: boolean): string[] {
  // `next dev` injects its CSS as <style> elements without a nonce.
  const elements = dev
    ? `${STYLE_HOSTS} 'unsafe-inline'`
    : `${STYLE_HOSTS} 'nonce-${nonce}' ${NEXT_NOT_FOUND_STYLE_HASH} ${NEXT_GLOBAL_ERROR_STYLE_HASH}`;
  return [`style-src ${elements}`, `style-src-elem ${elements}`, "style-src-attr 'unsafe-inline'"];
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
 * needs it) and lets its injected <style> elements in; production never gets either.
 */
export function pageContentSecurityPolicy(
  nonce: string,
  dev: boolean = process.env.NODE_ENV === 'development'
): string {
  if (!isValidNonce(nonce)) throw new Error('Invalid CSP nonce');
  return policy(
    `script-src 'nonce-${nonce}' 'strict-dynamic' ${SCRIPT_FALLBACK_HOSTS}${dev ? " 'unsafe-eval'" : ''}`,
    pageStyleDirectives(nonce, dev)
  );
}

/**
 * For responses the proxy doesn't handle (API routes, static files): no inline script, no eval.
 * Inline styles stay allowed for next-auth's sign-in and error pages.
 */
export const STATIC_CONTENT_SECURITY_POLICY = policy("script-src 'self'", [
  `style-src ${STYLE_HOSTS} 'unsafe-inline'`,
]);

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

/**
 * The learner's HTML for the live preview, with the nonce on each of its <style> tags. Only a
 * real <style> tag (name followed by whitespace, `>` or `/`): a custom element such as
 * <style-card> is left as it is.
 */
export function previewStyleNonces(html: string, nonce: string | null | undefined): string {
  const attribute = previewNonceAttribute(nonce);
  return attribute ? html.replace(/<style(?=[\s>/])/gi, (tag) => `${tag}${attribute}`) : html;
}

type CreateElement = Document['createElement'] & { styleNonce?: string };

/**
 * From now on, every <style> element that a script on this page creates gets `nonce`, so
 * Monaco's theme and decoration styles pass `style-src-elem` (Monaco has no nonce option).
 * Only script-created elements get it: a <style> in markup or innerHTML (an HTML injection)
 * still has none and stays blocked. Call it with `documentNonce()` before the editor loads.
 * Returns whether it is in place; calling it again changes nothing.
 */
export function nonceScriptCreatedStyles(nonce: string | null | undefined): boolean {
  if (typeof Document === 'undefined' || typeof HTMLStyleElement === 'undefined') return false;
  if (!isValidNonce(nonce)) return false;
  const proto = Document.prototype;
  if ((proto.createElement as CreateElement).styleNonce) return true;
  const value: string = nonce;
  const create = proto.createElement;
  const createElement = function (this: Document, tagName: string, options?: ElementCreationOptions) {
    const element = create.call(this, tagName, options);
    if (element instanceof HTMLStyleElement) element.nonce = value;
    return element;
  } as CreateElement;
  createElement.styleNonce = value;
  proto.createElement = createElement;
  return true;
}
