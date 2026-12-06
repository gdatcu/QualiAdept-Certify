import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const assignmentId = searchParams.get('assignmentId')?.trim();
  if (!assignmentId) {
    return NextResponse.json({ error: 'Missing assignmentId' }, { status: 400 });
  }

  const rawSkip = Number.parseInt(searchParams.get('skip') || '0', 10);
  const rawTake = Number.parseInt(searchParams.get('take') || '10', 10);
  const skip = Number.isFinite(rawSkip) && rawSkip >= 0 ? rawSkip : 0;
  const take = Number.isFinite(rawTake) ? Math.min(Math.max(rawTake, 1), 50) : 10;

  const userId = session.user.id;

  const [rows, totalCount] = await Promise.all([
    prisma.submission.findMany({
      where: { userId, assignmentId },
      orderBy: { submittedAt: 'desc' },
      skip,
      take,
      select: {
        id: true,
        codePayload: true,
        status: true,
        score: true,
        feedbackJSON: true,
        submittedAt: true,
      },
    }),
    prisma.submission.count({
      where: { userId, assignmentId },
    }),
  ]);

  return NextResponse.json({
    submissions: rows.map((s) => ({
      id: s.id,
      codePayload: s.codePayload,
      status: s.status,
      score: s.score,
      feedbackJSON: s.feedbackJSON,
      submittedAt: s.submittedAt.toISOString(),
    })),
    totalCount,
  });
}
