import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Extra limits for the grading endpoints (/api/validate/static and /api/validate/dynamic), on top of
 * the per-user checks already in each route (3 s per assignment, 10 per minute).
 *
 * - Per IP: at most PER_IP_MAX submissions per minute from one network. Kept in memory, so it is a
 *   best-effort first line (one counter per server instance); generous enough for a classroom
 *   behind one shared IP. Requests without a client IP header (local runs, tests) are not counted.
 * - Per user: at most PER_USER_HOUR_MAX submissions per hour, counted from the database, so it holds
 *   across instances. Every dynamic submission can start a GitHub Actions run on the grading runner.
 */
export const PER_IP_WINDOW_MS = 60_000;
export const PER_IP_MAX = 60;
export const PER_USER_HOUR_MS = 60 * 60_000;
export const PER_USER_HOUR_MAX = 60;
const MAX_TRACKED_IPS = 5000;

/** Client IP as set by Vercel: x-real-ip, else the first x-forwarded-for hop. */
export function clientIp(headers: Headers): string | null {
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || null;
}

interface Bucket {
  start: number;
  count: number;
}

export function createIpLimiter({ max = PER_IP_MAX, windowMs = PER_IP_WINDOW_MS, maxTracked = MAX_TRACKED_IPS } = {}) {
  const buckets = new Map<string, Bucket>();
  return {
    hit(ip: string, now: number = Date.now()): { ok: boolean; retryAfterSec: number } {
      let bucket = buckets.get(ip);
      if (!bucket || now - bucket.start >= windowMs) {
        if (!bucket && buckets.size >= maxTracked) {
          // Drop expired windows first, then the oldest entries, so active counters are never wiped.
          for (const [key, value] of buckets) {
            if (now - value.start >= windowMs) buckets.delete(key);
          }
          while (buckets.size >= maxTracked) {
            const oldest = buckets.keys().next().value;
            if (oldest === undefined) break;
            buckets.delete(oldest);
          }
        }
        // Re-insert so Map order stays "oldest window first".
        buckets.delete(ip);
        bucket = { start: now, count: 0 };
        buckets.set(ip, bucket);
      }
      bucket.count += 1;
      if (bucket.count > max) {
        return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.start + windowMs - now) / 1000)) };
      }
      return { ok: true, retryAfterSec: 0 };
    },
    size: () => buckets.size,
  };
}

const gradingIpLimiter = createIpLimiter();

function tooManyRequests(error: string, retryAfterSec: number) {
  return NextResponse.json({ error }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } });
}

/** Returns a 429 response when this network sent too many submissions in the last minute, else null. */
export function checkIpLimit(req: { headers: Headers }, isEn: boolean): NextResponse | null {
  const ip = clientIp(req.headers);
  if (!ip) return null;
  const result = gradingIpLimiter.hit(ip);
  if (result.ok) return null;
  return tooManyRequests(
    isEn
      ? `Too many submissions from this network. Try again in ${result.retryAfterSec} s.`
      : `Prea multe trimiteri din această rețea. Încearcă din nou peste ${result.retryAfterSec} s.`,
    result.retryAfterSec
  );
}

/** Returns a 429 response when the user already sent PER_USER_HOUR_MAX submissions this hour, else null. */
export async function checkHourlyUserLimit(userId: string, isEn: boolean): Promise<NextResponse | null> {
  let count = 0;
  try {
    const n = await prisma.submission.count({
      where: { userId, submittedAt: { gte: new Date(Date.now() - PER_USER_HOUR_MS) } },
    });
    count = typeof n === 'number' ? n : 0;
  } catch (err) {
    // Fail open: a failed count must not stop grading; the per-minute limit in the route still applies.
    console.error('[submission-limits] Hourly count failed:', err);
    return null;
  }
  if (count < PER_USER_HOUR_MAX) return null;
  return tooManyRequests(
    isEn
      ? `Hourly limit reached: at most ${PER_USER_HOUR_MAX} evaluations per hour. Try again later.`
      : `Ai atins limita orară: maximum ${PER_USER_HOUR_MAX} evaluări pe oră. Încearcă din nou mai târziu.`,
    600
  );
}
