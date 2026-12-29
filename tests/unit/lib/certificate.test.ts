import { describe, it, expect, vi, beforeEach } from 'vitest';
import { prisma } from '@/lib/prisma';
import {
  certificateIdFor,
  computeCompletion,
  findVerifiedCertificate,
  formatCertificateDate,
  isLearnerId,
  loadVerificationState,
  verificationUrl,
} from '@/lib/certificate';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    assignment: { findMany: vi.fn() },
    submission: { findMany: vi.fn() },
  },
}));

const ID = '3f2a9c1e-5b7d-4e2f-9a1b-0c4d6e8f1a2b';

describe('certificate helpers (shared by the PDF and /verify/{id})', () => {
  it('accepts only uuid learner ids', () => {
    expect(isLearnerId(ID)).toBe(true);
    expect(isLearnerId(ID.toUpperCase())).toBe(true);
    for (const bad of ['', 'u-1', `${ID}x`, `${ID}/../admin`, 'CERT-2027-3F2A9C', null, 42]) {
      expect(isLearnerId(bad), String(bad)).toBe(false);
    }
  });

  it('prints dates as DD.MM.YYYY in Romanian time', () => {
    expect(formatCertificateDate(new Date('2027-03-04T12:00:00Z'))).toBe('04.03.2027');
    // 22:30 UTC on 31 Dec is already 1 Jan in Bucharest (UTC+2)
    expect(formatCertificateDate(new Date('2026-12-31T22:30:00Z'))).toBe('01.01.2027');
  });

  it('builds the certificate ID from the year of issue and the first 6 hex digits of the id', () => {
    expect(certificateIdFor(ID, new Date('2027-03-04T12:00:00Z'))).toBe('CERT-2027-3F2A9C');
    expect(certificateIdFor(ID, new Date('2026-12-31T22:30:00Z'))).toBe('CERT-2027-3F2A9C');
    expect(certificateIdFor(ID, new Date('2026-12-31T21:30:00Z'))).toBe('CERT-2026-3F2A9C');
  });

  it('points the QR code at /verify/<id>', () => {
    expect(verificationUrl('https://certify.qualiadept.eu', ID)).toBe(`https://certify.qualiadept.eu/verify/${ID}`);
    expect(verificationUrl('http://localhost:3000/', ID)).toBe(`http://localhost:3000/verify/${ID}`);
  });
});

describe('computeCompletion', () => {
  const d = (s: string) => new Date(s);

  it('is complete when every required session has a PASS; the date is the last first pass', () => {
    const c = computeCompletion([0, 1, 2], [
      { module: 0, submittedAt: d('2027-01-10T10:00:00Z') },
      { module: 2, submittedAt: d('2027-03-04T09:00:00Z') },
      { module: 1, submittedAt: d('2027-02-01T10:00:00Z') },
      // a later resubmission of module 2 does not move the date
      { module: 2, submittedAt: d('2027-03-20T09:00:00Z') },
    ]);
    expect(c).toEqual({
      completed: true,
      passedModules: 3,
      totalModules: 3,
      completedAt: d('2027-03-04T09:00:00Z'),
    });
  });

  it('is not complete while a required session is missing', () => {
    const c = computeCompletion([0, 1, 2], [
      { module: 0, submittedAt: d('2027-01-10T10:00:00Z') },
      { module: 1, submittedAt: d('2027-02-01T10:00:00Z') },
    ]);
    expect(c.completed).toBe(false);
    expect(c.completedAt).toBeNull();
    expect(c.passedModules).toBe(2);
  });

  it('ignores passes of sessions that are not required and passes without a date', () => {
    const c = computeCompletion([1], [
      { module: 7, submittedAt: d('2027-01-10T10:00:00Z') },
      { module: 1, submittedAt: 'not a date' },
    ]);
    expect(c.completed).toBe(false);
    expect(c.passedModules).toBe(0);
  });

  it('is never complete when no session is required', () => {
    expect(computeCompletion([], []).completed).toBe(false);
  });
});

describe('findVerifiedCertificate / loadVerificationState', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function learner(passedModules: number[], isProfilePublic = true) {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: ID,
      name: 'Ana Popescu',
      isProfilePublic,
    } as any);
    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([
      { module: 0 },
      { module: 1 },
    ] as any);
    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce(
      passedModules.map((module, i) => ({
        submittedAt: new Date(Date.UTC(2027, 2, 1 + i, 10)),
        assignment: { module },
      })) as any
    );
  }

  it('returns the certificate of a learner who passed every session', async () => {
    learner([0, 1]);
    await expect(findVerifiedCertificate(ID)).resolves.toEqual({
      userId: ID,
      name: 'Ana Popescu',
      certificateId: 'CERT-2027-3F2A9C',
      issueDate: '02.03.2027',
      completedAt: new Date(Date.UTC(2027, 2, 2, 10)),
      isProfilePublic: true,
    });
    expect(vi.mocked(prisma.submission.findMany).mock.calls[0][0]).toMatchObject({
      where: { userId: ID, status: 'PASS', assignment: { isActive: true } },
    });
  });

  it('returns nothing for a learner who has not finished, so the page reveals no progress', async () => {
    learner([0]);
    await expect(loadVerificationState(ID)).resolves.toEqual({ status: 'not-found' });
  });

  it('returns nothing for an unknown id, after the same queries as for a real learner', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([{ module: 0 }] as any);
    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([] as any);
    await expect(loadVerificationState(ID)).resolves.toEqual({ status: 'not-found' });
    expect(prisma.assignment.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.submission.findMany).toHaveBeenCalledTimes(1);
  });

  it('never queries the database for a malformed id', async () => {
    await expect(loadVerificationState("1' OR '1'='1")).resolves.toEqual({ status: 'not-found' });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('reports "unavailable" (not "not found") when the database cannot be read', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(prisma.user.findUnique).mockRejectedValueOnce(new Error('Environment variable not found: DATABASE_URL'));
    await expect(loadVerificationState(ID)).resolves.toEqual({ status: 'unavailable' });
    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });
});
