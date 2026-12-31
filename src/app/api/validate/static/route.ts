import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { sendDiscordTriumphNotification } from '@/lib/webhook';
import { checkHourlyUserLimit, checkIpLimit } from '@/lib/submission-limits';
import {
  evaluateStaticRules,
  MAX_STATIC_PAYLOAD_CHARS,
  parseSubmissionFiles,
  stripCodeComments,
  type FeedbackItem,
  type MultiFilePayload,
  type ValidationResponse,
} from '@/lib/static-evaluator';

export { parseSubmissionFiles, stripCodeComments };
export type { FeedbackItem, MultiFilePayload, ValidationResponse };

export async function POST(req: NextRequest) {
  // The messages below switch to Romanian only when the request says locale 'ro' (the workspace always
  // sends it); without a locale they stay English, exactly as before.
  let explicitRo = false;
  try {
    let body;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON payload' },
        { status: 400 }
      );
    }

    const parsedFiles = parseSubmissionFiles(body);
    const { rawPayload, files, htmlCode } = parsedFiles;
    const locale = (body.locale || req.headers.get('accept-language')?.split(',')[0]?.split('-')[0] || 'ro').toLowerCase();
    const isEn = locale === 'en';
    explicitRo = typeof body.locale === 'string' && body.locale.toLowerCase() === 'ro';

    if (!rawPayload && !htmlCode && Object.keys(files).length === 0) {
      return NextResponse.json(
        { error: isEn ? 'Missing or invalid required field: htmlCode or codePayload' : 'Câmp obligatoriu lipsă: htmlCode sau codePayload' },
        { status: 400 }
      );
    }

    // Bounds parsing time and the stored payload; real homework is a few kilobytes (see MAX_HTML_DEPTH).
    if (Math.max(rawPayload.length, htmlCode.length) > MAX_STATIC_PAYLOAD_CHARS) {
      return NextResponse.json(
        {
          error: isEn
            ? `Payload too large: at most ${MAX_STATIC_PAYLOAD_CHARS.toLocaleString('en-US')} characters.`
            : `Cod prea mare: maximum ${MAX_STATIC_PAYLOAD_CHARS.toLocaleString('ro-RO')} de caractere.`,
        },
        { status: 400 }
      );
    }

    // Per-IP limit before any database work (best effort, see src/lib/submission-limits.ts)
    const ipLimited = checkIpLimit(req, isEn);
    if (ipLimited) return ipLimited;

    // Retrieve authenticated user session
    const session = await getAuthSession();

    // The user always comes from the signed-in session. A userId in the request body is ignored:
    // trusting it would let anyone submit as any learner (dynamic is not behind the proxy sign-in check).
    const candidateUserId = session?.user?.id;

    if (!candidateUserId) {
      return NextResponse.json(
        { error: 'Unauthorized: Please sign in with GitHub to submit code.' },
        { status: 401 }
      );
    }

    const userId: string = candidateUserId;

    // Enrollment Check: Verify user is enrolled or has TRAINER role
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { isEnrolled: true, role: true },
    });

    if (!dbUser || (!dbUser.isEnrolled && dbUser.role !== 'TRAINER')) {
      return NextResponse.json(
        {
          error: explicitRo
            ? 'Acces interzis: trebuie să fii înscris la curs ca să trimiți teme.'
            : 'Forbidden: Enrollment required to submit assignments.',
        },
        { status: 403 }
      );
    }

    // Determine assignmentId
    let assignmentId = body.assignmentId;
    if (!assignmentId || typeof assignmentId !== 'string') {
      let activeAssignment = await prisma.assignment.findFirst({
        where: { validationType: 'STATIC', isActive: true },
      });

      if (!activeAssignment) {
        activeAssignment = await prisma.assignment.create({
          data: {
            title: 'Session 1: Task Tracker HTML',
            description: 'Build a semantic HTML layout for a Task Tracker application.',
            module: 1,
            validationType: 'STATIC',
            isActive: true,
          },
        });
      }
      assignmentId = activeAssignment.id;
    }

    // 1. Time-based rate limit lock: Ensure 3 seconds between submissions for same user and assignment
    const recentSubmission = await prisma.submission.findFirst({
      where: { userId, assignmentId },
      orderBy: { submittedAt: 'desc' },
    });

    if (recentSubmission) {
      const timeDiffMs = Date.now() - new Date(recentSubmission.submittedAt).getTime();
      if (timeDiffMs < 3000) {
        return NextResponse.json(
          {
            error: explicitRo
              ? 'Te rugăm să aștepți câteva secunde înainte de a trimite din nou.'
              : 'Please wait a few seconds before submitting again.',
          },
          { status: 429 }
        );
      }
    }

    // 2. Global 1-minute window rate limit (max 10 evaluations per minute across all assignments)
    const recentSubmissionsCount = await prisma.submission.count({
      where: {
        userId,
        submittedAt: {
          gte: new Date(Date.now() - 60000),
        },
      },
    });

    if (recentSubmissionsCount >= 10) {
      return NextResponse.json(
        {
          error: explicitRo
            ? 'Limită depășită: maximum 10 evaluări pe minut, ca să nu suprasolicităm serverul.'
            : 'Rate limit exceeded. Maximum 10 evaluations per minute to prevent server overload.',
        },
        { status: 429 }
      );
    }

    // 3. Hourly per-user limit (and the per-IP limit above), see src/lib/submission-limits.ts
    const hourlyLimited = await checkHourlyUserLimit(userId, isEn);
    if (hourlyLimited) return hourlyLimited;

    // Fetch target assignment details
    const targetAssignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
    });

    if (!targetAssignment) {
      return NextResponse.json(
        {
          error: explicitRo
            ? 'Tema nu a fost găsită. Reîncarcă pagina din Dashboard.'
            : 'Assignment not found. Please refresh the page from your Dashboard.',
        },
        { status: 404 }
      );
    }

    const targetFileFilter =
      typeof body.targetFile === 'string' && body.targetFile.trim().length > 0
        ? body.targetFile.trim()
        : null;

    if (!targetFileFilter && targetAssignment.validationType === 'DYNAMIC') {
      return NextResponse.json(
        {
          error: isEn
            ? 'This module requires Two-Stage Dynamic E2E validation (/api/validate/dynamic). Please refresh the page and submit again.'
            : 'Acest modul necesită validare dinamică E2E în 2 etape (/api/validate/dynamic). Te rugăm să reîmprospătezi pagina și să retrimiti.',
        },
        { status: 400 }
      );
    }

    // Perform static validation checks via shared evaluator
    const { checks, score, isPass, status, dbStatus, isPartial } = evaluateStaticRules({
      validationRulesJson: targetAssignment.validationRules,
      parsedFiles,
      locale,
      targetFileFilter,
    });

    // Build standardized feedback object
    const responsePayload: ValidationResponse = {
      status,
      score,
      feedback: checks,
      isPartial,
      targetFile: targetFileFilter || undefined,
    };

    // Save submission to database using Prisma ONLY for full project submissions (not partial file tests)
    if (!isPartial) {
      const existingUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!existingUser) {
        await prisma.user.create({
          data: {
            id: userId,
            email: session?.user?.email || `${userId}@qualiadept.eu`,
            name: session?.user?.name || `Student ${userId}`,
            image: session?.user?.image || null,
            role: 'STUDENT',
          },
        });
      }

      await prisma.submission.create({
        data: {
          userId,
          assignmentId,
          codePayload: rawPayload || htmlCode,
          status: dbStatus,
          score,
          feedbackJSON: JSON.stringify(responsePayload),
        },
      });

      // Fire non-blocking Discord Triumph Webhook notification if score === 100
      if (isPass && score === 100) {
        const studentName = session?.user?.name || existingUser?.name || 'QA Student';
        try {
          await Promise.allSettled([
            sendDiscordTriumphNotification({
              studentName,
              userId,
              moduleNum: targetAssignment?.module || 1,
              assignmentTitle: targetAssignment?.title,
              validationType: 'STATIC',
            }),
          ]);
        } catch (err) {
          console.error('Post-validation async dispatch error:', err);
        }
      }
    }

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in static validation API route:', errorMessage);
    return NextResponse.json(
      { error: explicitRo ? 'Eroare internă de server' : 'Internal Server Error', details: errorMessage },
      { status: 500 }
    );
  }
}
