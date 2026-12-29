import { prisma } from '@/lib/prisma';
import { SITE_URL } from '@/lib/seo';

/**
 * One source of truth for the course certificate: who has earned it, on which day, its ID and
 * where its QR code points. Used by the PDF download (/api/certificate) and by the public
 * verification page (/verify/{id}), so the PDF and the page always show the same name, date and ID.
 */

export const CERTIFICATE_COURSE_NAME = 'QA Automation Engineer — TypeScript & Playwright';
export const DEFAULT_CERTIFICATE_NAME = 'QA Automation Student';
/** Dates on the certificate are Romanian calendar days, like the course schedule. */
export const CERTIFICATE_TIME_ZONE = 'Europe/Bucharest';

const LEARNER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Learner ids are Prisma uuid() values. Anything else is never looked up. */
export function isLearnerId(id: unknown): id is string {
  return typeof id === 'string' && LEARNER_ID_RE.test(id);
}

function dateParts(date: Date): { day: string; month: string; year: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CERTIFICATE_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: get('day'), month: get('month'), year: get('year') };
}

/** DD.MM.YYYY in Romanian time, as printed on the PDF ("Data / Date"). */
export function formatCertificateDate(date: Date): string {
  const { day, month, year } = dateParts(date);
  return `${day}.${month}.${year}`;
}

/** CERT-<year of issue>-<first 6 hex digits of the learner id>, as printed on the PDF. */
export function certificateIdFor(userId: string, issuedAt: Date): string {
  const shortHash = userId.replace(/-/g, '').substring(0, 6).toUpperCase();
  return `CERT-${dateParts(issuedAt).year}-${shortHash}`;
}

/** Path of the public verification page. Without a locale prefix, so the visitor's language applies. */
export function verificationPath(userId: string): string {
  return `/verify/${userId}`;
}

/** Address the PDF's QR code opens. */
export function verificationUrl(origin: string, userId: string): string {
  return `${origin.replace(/\/+$/, '')}${verificationPath(userId)}`;
}

/** Issuing organisation, as shown on LinkedIn. */
export const CERTIFICATE_ISSUER = 'QualiAdept';
/** Name of the credential in LinkedIn's "Licenses & certifications". Says what it is, like the PDF title. */
export const CERTIFICATION_NAME = `${CERTIFICATE_COURSE_NAME} (Certificate of Achievement)`;

/** The public verification address. Always production, whichever deployment builds the link. */
export function publicVerificationUrl(userId: string): string {
  return verificationUrl(SITE_URL, userId);
}

/** Month (1-12) and year of issue in Romanian time, the same calendar day as the PDF date. */
export function issueMonthYear(issuedAt: Date): { month: number; year: number } {
  const { month, year } = dateParts(issuedAt);
  return { month: Number(month), year: Number(year) };
}

/**
 * LinkedIn's "Add to profile" form for this certificate, pre-filled: certification name,
 * organisation, issue month and year, credential ID and credential URL (/verify/{id}). No expiry.
 */
export function linkedInAddToProfileUrl(userId: string, completedAt: Date): string {
  const { month, year } = issueMonthYear(completedAt);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: CERTIFICATION_NAME,
    organizationName: CERTIFICATE_ISSUER,
    issueYear: String(year),
    issueMonth: String(month),
    certUrl: publicVerificationUrl(userId),
    certId: certificateIdFor(userId, completedAt),
  });
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

export interface CertificateLinkData {
  certificateId: string;
  /** Path of the verification page in the given language, e.g. /ro/verify/<id>. */
  verifyPath: string;
  /** Public credential URL, as given to LinkedIn. */
  verifyUrl: string;
  linkedInUrl: string;
}

/** Links shown to a learner who earned the certificate (portfolio and dashboard). */
export function certificateLinksFor(userId: string, completedAt: Date, locale: 'en' | 'ro'): CertificateLinkData {
  return {
    certificateId: certificateIdFor(userId, completedAt),
    verifyPath: `/${locale}${verificationPath(encodeURIComponent(userId))}`,
    verifyUrl: publicVerificationUrl(userId),
    linkedInUrl: linkedInAddToProfileUrl(userId, completedAt),
  };
}

export interface PassRecord {
  module: number;
  submittedAt: Date | string;
}

export interface Completion {
  completed: boolean;
  passedModules: number;
  totalModules: number;
  /** The day the last required session was first passed; null until every session is passed. */
  completedAt: Date | null;
}

/**
 * The certificate is earned when every required session (module of an active assignment) has at
 * least one PASS (a PASS is 100%). completedAt is when the last of them was first passed, so it
 * stays the same when the learner downloads the PDF again or resubmits later.
 */
export function computeCompletion(requiredModules: Iterable<number>, passes: PassRecord[]): Completion {
  const required = new Set(requiredModules);
  const firstPass = new Map<number, number>();
  for (const pass of passes) {
    if (!required.has(pass.module)) continue;
    const time = new Date(pass.submittedAt).getTime();
    if (Number.isNaN(time)) continue;
    const previous = firstPass.get(pass.module);
    if (previous === undefined || time < previous) firstPass.set(pass.module, time);
  }
  const totalModules = required.size;
  const passedModules = firstPass.size;
  const completed = totalModules > 0 && passedModules === totalModules;
  return {
    completed,
    passedModules,
    totalModules,
    completedAt: completed ? new Date(Math.max(...Array.from(firstPass.values()))) : null,
  };
}

/** Completion of one learner, from the active assignments and their PASS submissions. */
export async function getCompletion(userId: string): Promise<Completion> {
  const [activeAssignments, passes] = await Promise.all([
    prisma.assignment.findMany({
      where: { isActive: true },
      select: { module: true },
    }),
    prisma.submission.findMany({
      where: { userId, status: 'PASS', assignment: { isActive: true } },
      select: { submittedAt: true, assignment: { select: { module: true } } },
    }),
  ]);
  return computeCompletion(
    activeAssignments.map((a) => a.module),
    passes.map((p) => ({ module: p.assignment.module, submittedAt: p.submittedAt }))
  );
}

export interface VerifiedCertificate {
  userId: string;
  name: string;
  certificateId: string;
  /** DD.MM.YYYY, the same text as on the PDF. */
  issueDate: string;
  completedAt: Date;
  isProfilePublic: boolean;
}

/**
 * What the public verification page may show. Only an earned certificate is returned; an unknown
 * id and a learner who has not finished both give null, so the page never reveals who is enrolled
 * or how far they got.
 */
export async function findVerifiedCertificate(userId: string): Promise<VerifiedCertificate | null> {
  if (!isLearnerId(userId)) return null;
  // Same queries for every well-formed id, so an unknown id and an unfinished learner also take
  // about the same time.
  const [user, completion] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, isProfilePublic: true },
    }),
    getCompletion(userId),
  ]);
  if (!user) return null;
  if (!completion.completed || !completion.completedAt) return null;
  return {
    userId: user.id,
    name: user.name || DEFAULT_CERTIFICATE_NAME,
    certificateId: certificateIdFor(user.id, completion.completedAt),
    issueDate: formatCertificateDate(completion.completedAt),
    completedAt: completion.completedAt,
    isProfilePublic: user.isProfilePublic,
  };
}

export type VerificationState =
  | { status: 'verified'; certificate: VerifiedCertificate }
  | { status: 'not-found' }
  | { status: 'unavailable' };

/** State of the verification page. A database or configuration failure is "unavailable", never "not found". */
export async function loadVerificationState(id: string): Promise<VerificationState> {
  if (!isLearnerId(id)) return { status: 'not-found' };
  try {
    const certificate = await findVerifiedCertificate(id);
    return certificate ? { status: 'verified', certificate } : { status: 'not-found' };
  } catch (error) {
    console.error(
      'Certificate verification lookup failed:',
      error instanceof Error ? error.message : 'Unknown error'
    );
    return { status: 'unavailable' };
  }
}
