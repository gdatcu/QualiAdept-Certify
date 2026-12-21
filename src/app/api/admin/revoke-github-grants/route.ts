import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

// ONE-OFF SECURITY ROUTE (21 Dec 2026) - delete after use.
// Revokes every stored GitHub OAuth grant for the Certify app (tokens were exposed in old
// public backup artifacts) and clears the stored tokens. Admin only, POST only, needs ?confirm=revoke.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getAuthSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const me = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isAdmin: true },
  });
  if (!me?.isAdmin) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (new URL(req.url).searchParams.get('confirm') !== 'revoke') {
    return NextResponse.json({ error: 'Missing confirm=revoke' }, { status: 400 });
  }

  const clientId = process.env.GITHUB_ID || process.env.AUTH_GITHUB_ID || '';
  const clientSecret =
    process.env.GITHUB_CLIENT_SECRET || process.env.GITHUB_SECRET || process.env.AUTH_GITHUB_SECRET || '';
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'GitHub OAuth app credentials are not configured' }, { status: 500 });
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const accounts = await prisma.account.findMany({
    where: { provider: 'github', access_token: { not: null } },
    select: { id: true, access_token: true },
  });

  const result = { total: accounts.length, revoked: 0, alreadyInvalid: 0, failed: 0, cleared: 0, errors: [] as number[] };

  const work = [...accounts];
  async function worker() {
    for (let acc = work.shift(); acc; acc = work.shift()) {
      try {
        const res = await fetch(`https://api.github.com/applications/${clientId}/grant`, {
          method: 'DELETE',
          headers: {
            Authorization: `Basic ${basic}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ access_token: acc.access_token }),
        });
        if (res.status === 204) result.revoked++;
        else if (res.status === 404 || res.status === 422) result.alreadyInvalid++;
        else {
          result.failed++;
          result.errors.push(res.status);
          continue;
        }
        await prisma.account.update({
          where: { id: acc.id },
          data: { access_token: null, refresh_token: null, id_token: null },
        });
        result.cleared++;
      } catch {
        result.failed++;
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);

  console.log('[revoke-github-grants]', JSON.stringify({ ...result, errors: result.errors.slice(0, 10) }));
  return NextResponse.json({ ...result, errors: result.errors.slice(0, 10) });
}