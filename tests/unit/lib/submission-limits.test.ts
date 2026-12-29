import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/prisma', () => ({
  prisma: { submission: { count: vi.fn() } },
}));

import { prisma } from '@/lib/prisma';
import {
  PER_IP_MAX,
  PER_USER_HOUR_MAX,
  checkHourlyUserLimit,
  checkIpLimit,
  clientIp,
  createIpLimiter,
} from '@/lib/submission-limits';

const req = (headers: Record<string, string> = {}) => ({ headers: new Headers(headers) });

describe('submission limits: client IP', () => {
  it('uses x-real-ip, then the first x-forwarded-for hop, else null', () => {
    expect(clientIp(new Headers({ 'x-real-ip': ' 203.0.113.7 ', 'x-forwarded-for': '198.51.100.1' }))).toBe('203.0.113.7');
    expect(clientIp(new Headers({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }))).toBe('198.51.100.1');
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe('submission limits: per-IP window', () => {
  it('allows max requests per window, then blocks with a Retry-After, then resets', () => {
    const limiter = createIpLimiter({ max: 3, windowMs: 60_000 });
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) expect(limiter.hit('a', t0 + i).ok).toBe(true);
    const blocked = limiter.hit('a', t0 + 10_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(50);
    expect(limiter.hit('b', t0 + 10_000).ok).toBe(true);
    expect(limiter.hit('a', t0 + 60_000).ok).toBe(true);
  });

  it('at the tracking cap evicts only the oldest network and keeps active counters', () => {
    const limiter = createIpLimiter({ max: 1, windowMs: 60_000, maxTracked: 3 });
    const t0 = 2_000_000;
    expect(limiter.hit('a', t0).ok).toBe(true);
    expect(limiter.hit('b', t0 + 1).ok).toBe(true);
    expect(limiter.hit('c', t0 + 2).ok).toBe(true);
    expect(limiter.hit('c', t0 + 3).ok).toBe(false);
    expect(limiter.hit('d', t0 + 4).ok).toBe(true);
    expect(limiter.size()).toBe(3);
    expect(limiter.hit('c', t0 + 5).ok).toBe(false);
    expect(limiter.hit('a', t0 + 6).ok).toBe(true);
  });

  it('checkIpLimit returns 429 after PER_IP_MAX requests from one IP and ignores requests without an IP', async () => {
    const r = req({ 'x-real-ip': '203.0.113.250' });
    for (let i = 0; i < PER_IP_MAX; i++) expect(checkIpLimit(r, true)).toBeNull();
    const res = checkIpLimit(r, false);
    expect(res?.status).toBe(429);
    expect(res?.headers.get('Retry-After')).toMatch(/^\d+$/);
    expect((await res!.json()).error).toContain('Prea multe trimiteri');
    for (let i = 0; i < PER_IP_MAX + 5; i++) expect(checkIpLimit(req(), true)).toBeNull();
  });
});

describe('submission limits: per-user hour', () => {
  beforeEach(() => vi.clearAllMocks());

  it('allows up to PER_USER_HOUR_MAX - 1 previous submissions, then returns 429', async () => {
    vi.mocked(prisma.submission.count).mockResolvedValueOnce(PER_USER_HOUR_MAX - 1);
    expect(await checkHourlyUserLimit('u-1', true)).toBeNull();
    vi.mocked(prisma.submission.count).mockResolvedValueOnce(PER_USER_HOUR_MAX);
    const res = await checkHourlyUserLimit('u-1', true);
    expect(res?.status).toBe(429);
    expect((await res!.json()).error).toContain(`${PER_USER_HOUR_MAX} evaluations per hour`);
    const where = vi.mocked(prisma.submission.count).mock.calls[0][0]?.where as unknown as { userId: string; submittedAt: { gte: Date } };
    expect(where.userId).toBe('u-1');
    expect(Date.now() - where.submittedAt.gte.getTime()).toBeGreaterThanOrEqual(59 * 60_000);
  });

  it('fails open when the count fails', async () => {
    vi.mocked(prisma.submission.count).mockRejectedValueOnce(new Error('db down'));
    expect(await checkHourlyUserLimit('u-1', true)).toBeNull();
  });
});
