import { NextAuthOptions, getServerSession } from 'next-auth';
import GithubProvider from 'next-auth/providers/github';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@/lib/prisma';
import { Adapter } from 'next-auth/adapters';
import type { JWT } from 'next-auth/jwt';
import { GITHUB_SIGN_IN_SCOPE } from '@/lib/github-scopes';

// How often a signed-in session re-reads its role/admin/enrollment flags from the database.
const ACCESS_CLAIMS_REFRESH_MS = 5 * 60 * 1000;

export async function refreshAccessClaims(token: JWT): Promise<JWT> {
  try {
    const fresh = await prisma.user.findUnique({
      where: { id: token.id as string },
      select: { role: true, isAdmin: true, isEnrolled: true },
    });
    token.role = fresh?.role || 'STUDENT';
    token.isAdmin = fresh?.isAdmin ?? false;
    token.isEnrolled = fresh?.isEnrolled ?? false;
    token.claimsCheckedAt = Date.now();
  } catch (dbErr) {
    console.error('[NextAuth] Failed to refresh access claims from DB:', dbErr);
  }
  return token;
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma) as Adapter,
  session: {
    strategy: 'jwt',
  },
  providers: [
    GithubProvider({
      clientId: process.env.GITHUB_ID || process.env.AUTH_GITHUB_ID || '',
      clientSecret:
        process.env.GITHUB_CLIENT_SECRET ||
        process.env.GITHUB_SECRET ||
        process.env.AUTH_GITHUB_SECRET ||
        '',
      authorization: {
        params: {
          // Profile + e-mail only, no write access to the learner's repositories (see github-scopes.ts).
          scope: GITHUB_SIGN_IN_SCOPE,
        },
      },
      // No allowDangerousEmailAccountLinking: a sign-in only joins an account through the same GitHub account.
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, account }) {
      if (account) {
        try {
          await prisma.account.updateMany({
            where: {
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
            data: {
              access_token: account.access_token,
              refresh_token: account.refresh_token,
              expires_at: account.expires_at,
              scope: account.scope,
              token_type: account.token_type,
              id_token: account.id_token,
            },
          });
        } catch (dbErr) {
          console.error('[NextAuth] Failed to update account tokens in DB:', dbErr);
        }
      }
      if (user) {
        token.id = user.id;
        token.role = user.role || 'STUDENT';
        token.isEnrolled = (user as { isEnrolled?: boolean }).isEnrolled ?? false;
        token.isAdmin = (user as { isAdmin?: boolean }).isAdmin ?? false;
        token.claimsCheckedAt = Date.now();
      } else if (
        token.id &&
        (trigger === 'update' ||
          typeof token.claimsCheckedAt !== 'number' ||
          Date.now() - (token.claimsCheckedAt as number) > ACCESS_CLAIMS_REFRESH_MS)
      ) {
        // SECURITY: role, isAdmin and isEnrolled are always re-read from the database.
        // The client-side update() payload is never trusted for access claims.
        await refreshAccessClaims(token);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as string) || 'STUDENT';
        session.user.isEnrolled = (token.isEnrolled as boolean) ?? false;
        session.user.isAdmin = (token.isAdmin as boolean) ?? false;
      }
      return session;
    },
  },
  // No hard-coded fallback: NextAuth refuses to sign sessions in production when this is missing.
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  debug: false,
};

import { cache } from 'react';

export const getAuthSession = cache(() => getServerSession(authOptions));

/**
 * Only for pages that also work signed out (the public home page). If the session can't be read
 * (no NEXTAUTH_SECRET, as on preview deployments of feature branches, or an auth outage), the
 * visitor is shown the page as signed out instead of a server error. Never use it to decide
 * access: protected pages, server actions and API routes keep getAuthSession, which fails loudly.
 */
export const getOptionalAuthSession = cache(async () => {
  try {
    return await getAuthSession();
  } catch (err) {
    console.error('[NextAuth] Session unavailable, rendering the page as signed out:', err);
    return null;
  }
});
