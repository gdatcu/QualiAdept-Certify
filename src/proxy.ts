import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { getToken } from 'next-auth/jwt';
import { routing } from './i18n/routing';
import { CSP_NONCE_HEADER, createNonce, pageContentSecurityPolicy } from './lib/csp';

const intlMiddleware = createMiddleware(routing);

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // No hard-coded fallback: without a configured secret, nobody is treated as signed in.
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;

  // Normalize path by stripping /en or /ro prefix for role checks
  const pathnameWithoutLocale = pathname.replace(/^\/(en|ro)(\/|$)/, '/');

  const isProtected =
    pathnameWithoutLocale.startsWith('/trainer') ||
    pathnameWithoutLocale.startsWith('/admin') ||
    pathnameWithoutLocale.startsWith('/assignment') ||
    pathnameWithoutLocale.startsWith('/leaderboard') ||
    pathname.startsWith('/api/validate/static');

  if (isProtected) {
    const token = secret ? await getToken({ req, secret }) : null;

    // Protect /trainer route (Strictly TRAINER role required)
    if (pathnameWithoutLocale.startsWith('/trainer')) {
      if (!token) {
        const loginUrl = new URL('/en', req.url);
        loginUrl.searchParams.set('error', 'Unauthenticated');
        return NextResponse.redirect(loginUrl);
      }

      if (token.role !== 'TRAINER') {
        const homeUrl = new URL('/en', req.url);
        homeUrl.searchParams.set('error', 'AccessDenied');
        return NextResponse.redirect(homeUrl);
      }
    }

    // Protect /admin route (Strictly isAdmin or TRAINER required)
    if (pathnameWithoutLocale.startsWith('/admin')) {
      if (!token) {
        const loginUrl = new URL('/en', req.url);
        loginUrl.searchParams.set('error', 'Unauthenticated');
        return NextResponse.redirect(loginUrl);
      }

      if (!token.isAdmin && token.role !== 'TRAINER') {
        const homeUrl = new URL('/en', req.url);
        homeUrl.searchParams.set('error', 'AccessDenied');
        return NextResponse.redirect(homeUrl);
      }
    }

    // Protect /assignment and /leaderboard routes (Authenticated session required)
    if (
      pathnameWithoutLocale.startsWith('/assignment') ||
      pathnameWithoutLocale.startsWith('/leaderboard')
    ) {
      if (!token) {
        const loginUrl = new URL('/en', req.url);
        loginUrl.searchParams.set('error', 'Unauthenticated');
        return NextResponse.redirect(loginUrl);
      }
    }

    // Protect /api/validate/static route (Authenticated session required)
    if (pathname.startsWith('/api/validate/static')) {
      if (!token) {
        return NextResponse.json(
          { error: 'Unauthorized: Please sign in with GitHub to submit code.' },
          { status: 401 }
        );
      }
      return NextResponse.next();
    }
  }

  // Delegate UI page routes to next-intl middleware, with a fresh CSP nonce for this page
  return withPageCsp(req, intlMiddleware);
}

/**
 * Per-request nonce CSP for pages (src/lib/csp.ts). Next.js reads the nonce from the request's
 * Content-Security-Policy header and adds it to its own scripts; next-intl forwards the request
 * headers to the page, and server components read the nonce from `x-nonce`. The response
 * header replaces the static policy from next.config.ts.
 */
function withPageCsp(req: NextRequest, handle: (req: NextRequest) => NextResponse): NextResponse {
  const nonce = createNonce();
  const policy = pageContentSecurityPolicy(nonce);
  req.headers.set(CSP_NONCE_HEADER, nonce);
  req.headers.set('Content-Security-Policy', policy);
  const res = handle(req);
  res.headers.set('Content-Security-Policy', policy);
  return res;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)', '/api/validate/static'],
};