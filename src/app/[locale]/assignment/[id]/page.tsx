import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { getLocalizedAssignment } from '@/lib/curriculum-i18n';
import { toPublicRules } from '@/lib/public-rules';
import { CSP_NONCE_HEADER } from '@/lib/csp';
import AssignmentWorkspace from './AssignmentWorkspace';

interface PageProps {
  params: Promise<{
    id: string;
    locale?: string;
  }>;
}

export default async function AssignmentPage({ params }: PageProps) {
  const { id } = await params;

  if (!id) {
    notFound();
  }

  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect('/');
  }

  const userId = session.user.id;

  // Execute fresh assignment retrieval and all user queries strictly in parallel (Zero Waterfall)
  const [assignment, currentUser, currentSubmissions, totalSubmissionsCount, userPassedSubmissions] = await Promise.all([
    prisma.assignment.findUnique({
      where: { id },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        isEnrolled: true,
        role: true,
      },
    }),
    prisma.submission.findMany({
      where: {
        userId,
        assignmentId: id,
      },
      orderBy: {
        submittedAt: 'desc',
      },
      take: 10,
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
      where: {
        userId,
        assignmentId: id,
      },
    }),
    prisma.submission.findMany({
      where: {
        userId,
        status: 'PASS',
      },
      orderBy: { submittedAt: 'desc' },
      select: {
        codePayload: true,
        assignment: {
          select: { module: true },
        },
      },
    }),
  ]);

  if (!assignment) {
    notFound();
  }

  // Enrollment Guard: Enforce redirection to /enroll if user is not enrolled and not a trainer
  if (!currentUser || (!currentUser.isEnrolled && currentUser.role !== 'TRAINER')) {
    redirect('/enroll');
  }

  // Server-side Drip Content Guard (Publish status + unlockDate check)
  if (currentUser.role !== 'TRAINER') {
    if (assignment.isPublished === false) {
      redirect('/');
    }
    if (assignment.unlockDate && new Date() < new Date(assignment.unlockDate)) {
      redirect('/');
    }
  }

  // Server-side prerequisite guard evaluated in-memory
  if (assignment.module > 1 && currentUser.role !== 'TRAINER') {
    const passedModules = new Set(userPassedSubmissions.map((s) => s.assignment.module));
    if (!passedModules.has(assignment.module - 1)) {
      redirect('/');
    }
  }

  const prevPassedSubmission = userPassedSubmissions.find(
    (s) => s.assignment.module === assignment.module - 1
  );

  // Fetch next curriculum module metadata for accurate unlock banner messaging
  const nextAssignmentRecord = await prisma.assignment.findFirst({
    where: {
      module: assignment.module + 1,
      isActive: true,
    },
    select: {
      module: true,
      isPublished: true,
      unlockDate: true,
    },
  });

  const tAssignments = await getTranslations('Assignments');
  const localizedAssignment = getLocalizedAssignment(assignment, (key) => tAssignments(key as Parameters<typeof tAssignments>[0]));

  // The live preview iframe inherits the page's CSP, so its inline script needs this page's nonce.
  const cspNonce = (await headers()).get(CSP_NONCE_HEADER);

  const initialSubmissions = currentSubmissions.map((s) => ({
    id: s.id,
    codePayload: s.codePayload,
    status: s.status,
    score: s.score,
    feedbackJSON: s.feedbackJSON,
    submittedAt: s.submittedAt.toISOString(),
  }));

  return (
    <AssignmentWorkspace
      assignment={{
        id: localizedAssignment.id,
        title: localizedAssignment.title,
        description: localizedAssignment.description,
        module: localizedAssignment.module,
        validationType: localizedAssignment.validationType,
        // SECURITY: only display fields reach the browser; the checks stay on the server.
        validationRules: toPublicRules(assignment.validationRules),
      }}
      initialSubmissions={initialSubmissions}
      initialTotalSubmissions={totalSubmissionsCount}
      previousPassedPayload={prevPassedSubmission?.codePayload || null}
      cspNonce={cspNonce}
      nextModule={
        nextAssignmentRecord
          ? {
              module: nextAssignmentRecord.module,
              isPublished: nextAssignmentRecord.isPublished !== false,
              unlockDate: nextAssignmentRecord.unlockDate
                ? nextAssignmentRecord.unlockDate.toISOString()
                : null,
            }
          : null
      }
    />
  );
}
