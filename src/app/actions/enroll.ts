'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

// Messages per language. The enroll form sends locale=en on English pages; anything else stays Romanian.
const ENROLL_MESSAGES = {
  en: {
    authRequired: 'Sign-in required: please sign in with GitHub.',
    emptyToken: 'Please enter your access code.',
    userNotFound: 'User not found. Please sign in again.',
    locked: 'Account temporarily locked after repeated attempts. Try again in 15 minutes.',
    expired: 'The period for entering the access code has ended.',
    unavailable: 'Enrollment is temporarily unavailable. Please contact your trainer.',
    wrongCode: 'Incorrect access code.',
  },
  ro: {
    authRequired: 'Autentificare necesară: Te rugăm să te autentifici cu GitHub.',
    emptyToken: 'Te rugăm să introduci codul de acces.',
    userNotFound: 'Utilizatorul nu a fost găsit. Te rugăm să te reautentifici.',
    locked: 'Cont blocat temporar din cauza încercărilor repetate. Încearcă din nou în 15 minute.',
    expired: 'Perioada de introducere a codului a expirat.',
    unavailable: 'Înrolarea este temporar indisponibilă. Te rugăm să contactezi trainerul.',
    wrongCode: 'Cod de acces incorect.',
  },
} as const;

export async function verifyToken(formData: FormData) {
  const msg = ENROLL_MESSAGES[formData.get('locale') === 'en' ? 'en' : 'ro'];
  const session = await getAuthSession();
  if (!session || !session.user?.id) {
    return {
      success: false,
      error: msg.authRequired,
    };
  }

  const rawToken = formData.get('token');
  const submittedToken = typeof rawToken === 'string' ? rawToken.trim() : '';

  if (!submittedToken) {
    return {
      success: false,
      error: msg.emptyToken,
    };
  }

  // Query user from database for rate limiting & lockout status
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!user) {
    return {
      success: false,
      error: msg.userNotFound,
    };
  }

  const now = new Date();

  // a. Brute Force Check: Lockout validation
  if (user.lockoutUntil && new Date(user.lockoutUntil) > now) {
    return {
      success: false,
      error: msg.locked,
    };
  }

  // b. Expiration Check: Compare current time against token expiration date
  const expirationEnv = process.env.TOKEN_EXPIRATION_DATE;
  if (expirationEnv) {
    const expirationDate = new Date(expirationEnv);
    if (!isNaN(expirationDate.getTime()) && now > expirationDate) {
      return {
        success: false,
        error: msg.expired,
      };
    }
  }

  // c. Validation: Compare submitted token against environment secret.
  // No hard-coded fallback: if ENROLLMENT_TOKEN is not configured, every code is rejected.
  const expectedToken = process.env.ENROLLMENT_TOKEN?.trim();
  if (!expectedToken) {
    console.error('[enroll] ENROLLMENT_TOKEN is not configured; rejecting enrollment attempt.');
    return {
      success: false,
      error: msg.unavailable,
    };
  }
  const isMatch = submittedToken === expectedToken;

  if (!isMatch) {
    // d. On Failure: Increment failed attempts and trigger 15-minute lockout if >= 5 attempts
    const newFailedAttempts = user.failedAttempts + 1;
    const shouldLock = newFailedAttempts >= 5;
    const lockoutTime = shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedAttempts: newFailedAttempts,
        lockoutUntil: lockoutTime,
      },
    });

    return {
      success: false,
      error: shouldLock ? msg.locked : msg.wrongCode,
    };
  }

  // e. On Success: Mark user as enrolled, reset attempts and lockout status
  await prisma.user.update({
    where: { id: user.id },
    data: {
      isEnrolled: true,
      failedAttempts: 0,
      lockoutUntil: null,
    },
  });

  revalidatePath('/');
  revalidatePath('/enroll');
  revalidatePath('/assignment/[id]', 'page');

  return { success: true };
}