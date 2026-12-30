/**
 * Who may see the source code of a passed session on a learner's public portfolio.
 *
 * During the course a classmate's passing code is an answer key, so it is shown only to:
 *   - the author,
 *   - trainers and admins,
 *   - learners who have already passed that same session (nothing left to copy).
 * After the cohort ends (the day after Demo Day) the code is public again, for employers.
 * Badges, scores and dates stay public at all times.
 */

// 5 Mar 2027 00:00 Europe/Bucharest — the day after Demo Day (Session 20, 4 Mar 2027).
export const DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM = '2027-03-04T22:00:00Z';

export function getPortfolioCodePublicFrom(raw: string | undefined = process.env.PORTFOLIO_CODE_PUBLIC_FROM): Date {
  const parsed = raw ? new Date(raw) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date(DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM);
}

export interface PortfolioViewer {
  id?: string | null;
  role?: string | null;
  isAdmin?: boolean | null;
}

export function isPortfolioCodePublic(now: Date = new Date(), publicFrom: Date = getPortfolioCodePublicFrom()): boolean {
  return now.getTime() >= publicFrom.getTime();
}

/** True when the viewer may see every module's code without a per-module check. */
export function canViewAllPortfolioCode({
  ownerId,
  viewer,
  now = new Date(),
  publicFrom = getPortfolioCodePublicFrom(),
}: {
  ownerId: string;
  viewer: PortfolioViewer | null | undefined;
  now?: Date;
  publicFrom?: Date;
}): boolean {
  if (isPortfolioCodePublic(now, publicFrom)) return true;
  if (!viewer?.id) return false;
  return viewer.id === ownerId || viewer.role === 'TRAINER' || viewer.isAdmin === true;
}

export function canViewPortfolioCode({
  module,
  ownerId,
  viewer,
  viewerPassedModules,
  now = new Date(),
  publicFrom = getPortfolioCodePublicFrom(),
}: {
  module: number;
  ownerId: string;
  viewer: PortfolioViewer | null | undefined;
  viewerPassedModules: ReadonlySet<number>;
  now?: Date;
  publicFrom?: Date;
}): boolean {
  if (canViewAllPortfolioCode({ ownerId, viewer, now, publicFrom })) return true;
  return Boolean(viewer?.id) && viewerPassedModules.has(module);
}

/**
 * "Sync to GitHub" writes a learner's passed code to a PUBLIC GitHub repository, so before the
 * portfolio code date it would publish an answer key and get around the portfolio rule above
 * (audit 30 Dec 2026: 12 learner repos already held verified code for S0-S13). Learners can sync
 * from that date on; trainers and admins keep it (the people who see every portfolio's code).
 */
export function canSyncCodeToGitHub({
  viewer,
  now = new Date(),
  publicFrom = getPortfolioCodePublicFrom(),
}: {
  viewer: PortfolioViewer | null | undefined;
  now?: Date;
  publicFrom?: Date;
}): boolean {
  if (!viewer?.id) return false;
  if (isPortfolioCodePublic(now, publicFrom)) return true;
  return viewer.role === 'TRAINER' || viewer.isAdmin === true;
}

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_RO = [
  'ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
  'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie',
];

/** The calendar day (Europe/Bucharest) from which learners can sync, e.g. "5 March 2027" / "5 martie 2027".
 * Month names are spelled out here so the server and the browser always print the same text. */
export function formatGitHubSyncOpensOn(publicFrom: Date, locale: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(publicFrom);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const months = locale === 'en' ? MONTHS_EN : MONTHS_RO;
  return `${part('day')} ${months[part('month') - 1]} ${part('year')}`;
}

/** Shown to a learner instead of the sync buttons, and returned by /api/github/sync (403). */
export function githubSyncLockedNotice(publicFrom: Date, locale: string): string {
  const date = formatGitHubSyncOpensOn(publicFrom, locale);
  return locale === 'en'
    ? `Sync to GitHub opens on ${date}, when course code becomes public. Until then your passed code stays on Certify, so a public GitHub repository can't give other learners the answers. Your score and badge are saved.`
    : `Sincronizarea pe GitHub se deschide pe ${date}, când codul din curs devine public. Până atunci codul tău validat rămâne pe Certify, ca un repository public pe GitHub să nu le dea colegilor rezolvările. Scorul și insigna ta sunt salvate.`;
}
