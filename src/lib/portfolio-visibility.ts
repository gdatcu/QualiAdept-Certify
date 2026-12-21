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

// 19 Feb 2027 00:00 Europe/Bucharest — the day after Demo Day (Session 20, 18 Feb 2027).
export const DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM = '2027-02-18T22:00:00Z';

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
