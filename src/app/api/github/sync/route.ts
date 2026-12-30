import { NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { syncModuleCodeToGitHub } from '@/lib/github-sync';
import { canSyncCodeToGitHub, getPortfolioCodePublicFrom, githubSyncLockedNotice } from '@/lib/portfolio-visibility';

// Messages per language. The workspace sends locale=en on English pages; anything else stays Romanian.
const SYNC_ROUTE_TEXT = {
  en: {
    authRequired: 'Sign-in required: please sign in with GitHub.',
    missingAssignmentId: 'The assignment ID is required.',
    assignmentNotFound: 'The assignment was not found.',
    noPassedSolution: 'There is no passed solution for this assignment to sync yet.',
    syncFailed: 'GitHub sync failed.',
    internalError: 'Internal server error during GitHub sync.',
  },
  ro: {
    authRequired: 'Autentificare necesară: Te rugăm să te autentifici cu GitHub.',
    missingAssignmentId: 'ID-ul temei este obligatoriu.',
    assignmentNotFound: 'Tema specificată nu a fost găsită.',
    noPassedSolution: 'Nu există o rezolvare validată pentru această temă pentru a fi sincronizată.',
    syncFailed: 'Eroare la sincronizarea pe GitHub.',
    internalError: 'Eroare internă de server la sincronizarea GitHub.',
  },
} as const;

/** English text for each error code of syncModuleCodeToGitHub (its own messages are Romanian).
 * Not exported: a route file may only export HTTP handlers and route config. */
const SYNC_ERROR_TEXT_EN: Record<string, string> = {
  NO_TOKEN: 'GitHub sign-in required: please sign in with GitHub again to allow syncing to your profile.',
  TOKEN_UNAUTHORIZED: 'GitHub permissions expired or insufficient. Please re-authenticate with GitHub.',
  SCOPE_INSUFFICIENT:
    "GitHub sync needs write access to your public repositories, which you didn't grant at sign-in. Nothing was changed in your GitHub account.",
  SYNC_TIMEOUT: 'GitHub sync timed out. Please try again.',
  INVALID_ARGUMENTS: 'There are no valid files to sync to GitHub.',
  COMMIT_FAILED: 'GitHub sync could not save your files. Please try again; if it keeps failing, re-authenticate with GitHub.',
  UNEXPECTED_ERROR: 'Unexpected error while syncing to GitHub.',
};

export async function POST(req: Request) {
  let text: (typeof SYNC_ROUTE_TEXT)['en' | 'ro'] = SYNC_ROUTE_TEXT.ro;
  try {
    const body = await req.json().catch(() => ({}));
    const isEn = body?.locale === 'en';
    text = isEn ? SYNC_ROUTE_TEXT.en : SYNC_ROUTE_TEXT.ro;

    const session = await getAuthSession();
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: text.authRequired }, { status: 401 });
    }

    const userId = session.user.id;

    // Sync writes to a PUBLIC GitHub repo: learners only once portfolio code is public, before any
    // DB read or GitHub call (src/lib/portfolio-visibility.ts). Trainers and admins keep it.
    const codePublicFrom = getPortfolioCodePublicFrom();
    const viewer = { id: userId, role: session.user.role, isAdmin: session.user.isAdmin };
    if (!canSyncCodeToGitHub({ viewer, publicFrom: codePublicFrom })) {
      return NextResponse.json(
        { error: githubSyncLockedNotice(codePublicFrom, isEn ? 'en' : 'ro'), code: 'SYNC_NOT_YET_AVAILABLE' },
        { status: 403 }
      );
    }

    const { assignmentId, codePayload: directCode, targetFile } = body;

    if (!assignmentId) {
      return NextResponse.json(
        { error: text.missingAssignmentId },
        { status: 400 }
      );
    }

    // Fetch target assignment
    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
    });

    if (!assignment) {
      return NextResponse.json(
        { error: text.assignmentNotFound },
        { status: 404 }
      );
    }

    let codeToSync = directCode;

    // If no code is explicitly passed in request body, retrieve user's latest passing submission
    if (!codeToSync || typeof codeToSync !== 'string' || !codeToSync.trim()) {
      const bestSubmission = await prisma.submission.findFirst({
        where: {
          userId,
          assignmentId,
          status: 'PASS',
        },
        orderBy: { submittedAt: 'desc' },
      });

      if (!bestSubmission || !bestSubmission.codePayload) {
        return NextResponse.json(
          { error: text.noPassedSolution },
          { status: 400 }
        );
      }

      codeToSync = bestSubmission.codePayload;
    }

    // Perform synchronization to GitHub
    const syncResult = await syncModuleCodeToGitHub({
      userId,
      moduleNum: assignment.module,
      assignmentTitle: assignment.title,
      codePayload: codeToSync,
      validationType: assignment.validationType,
      targetFile: typeof targetFile === 'string' && targetFile.trim().length > 0 ? targetFile.trim() : undefined,
    });

    if (!syncResult.success) {
      const status = syncResult.error === 'SYNC_TIMEOUT' ? 504 : 400;
      return NextResponse.json(
        {
          error: isEn
            ? SYNC_ERROR_TEXT_EN[syncResult.error ?? ''] || text.syncFailed
            : syncResult.message || text.syncFailed,
          code: syncResult.error,
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        upToDate: Boolean(syncResult.upToDate),
        repoUrl: syncResult.repoUrl,
        commitUrl: syncResult.commitUrl,
        filePath: syncResult.filePath,
        syncedFiles: syncResult.syncedFiles,
        commitMessage: syncResult.commitMessage,
        message: syncResult.message,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('API /api/github/sync error:', error);
    return NextResponse.json(
      { error: text.internalError },
      { status: 500 }
    );
  }
}
