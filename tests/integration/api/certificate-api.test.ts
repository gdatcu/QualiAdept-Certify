import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '@/app/api/certificate/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { Readable } from 'stream';
import QRCode from 'qrcode';
import { renderToStream } from '@react-pdf/renderer';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
    assignment: {
      findMany: vi.fn(),
    },
    submission: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QR') },
}));

vi.mock('@react-pdf/renderer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@react-pdf/renderer')>();
  return {
    ...actual,
    renderToStream: vi.fn().mockImplementation(async () => {
      const stream = new Readable();
      stream._read = () => {};
      setTimeout(() => {
        stream.push(Buffer.from('%PDF-1.4 Mock PDF Content'));
        stream.push(null);
      }, 10);
      return stream;
    }),
  };
});

describe('/api/certificate Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 if user is unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce(null);

    const req = new NextRequest('http://localhost:3000/api/certificate');
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it('returns 404 if user does not exist in DB', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({
      user: { id: 'u-1', role: 'STUDENT' },
    } as any);

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(null);

    const req = new NextRequest('http://localhost:3000/api/certificate');
    const res = await GET(req);
    expect(res.status).toBe(404);
  });

  it('returns 403 if curriculum is incomplete for student', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({
      user: { id: 'u-1', role: 'STUDENT' },
    } as any);

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: 'u-1',
      name: 'Student',
    } as any);

    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([
      { id: 'a-1', module: 1 },
      { id: 'a-2', module: 2 },
    ] as any);

    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([
      { submittedAt: new Date('2027-02-01T10:00:00Z'), assignment: { module: 1 } },
    ] as any);

    const req = new NextRequest('http://localhost:3000/api/certificate');
    const res = await GET(req);
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toContain('Certificate is locked');
  });

  it('returns 200 PDF stream when user has completed 100% of modules', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({
      user: { id: 'u-1', name: 'George Datcu', role: 'STUDENT' },
    } as any);

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: 'u-1',
      name: 'George Datcu',
    } as any);

    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([
      { id: 'a-1', module: 1 },
    ] as any);

    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([
      { submittedAt: new Date('2027-03-04T09:00:00Z'), assignment: { module: 1 } },
    ] as any);

    const req = new NextRequest('http://localhost:3000/api/certificate');
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
  });

  it('prints the completion date and its ID, and points the QR code at /verify/<id>', async () => {
    const id = '3f2a9c1e-5b7d-4e2f-9a1b-0c4d6e8f1a2b';
    vi.mocked(getAuthSession).mockResolvedValueOnce({
      user: { id, name: 'Ana Popescu', role: 'STUDENT' },
    } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({ id, name: 'Ana Popescu' } as any);
    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([{ module: 0 }, { module: 1 }] as any);
    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([
      { submittedAt: new Date('2027-01-10T10:00:00Z'), assignment: { module: 0 } },
      { submittedAt: new Date('2027-03-04T09:00:00Z'), assignment: { module: 1 } },
    ] as any);

    const res = await GET(new NextRequest('http://localhost:3000/api/certificate'));
    expect(res.status).toBe(200);
    expect(vi.mocked(QRCode.toDataURL).mock.calls[0][0]).toBe(`http://localhost:3000/verify/${id}`);
    const props = (vi.mocked(renderToStream).mock.calls[0][0] as any).props;
    expect(props.certificateId).toBe('CERT-2027-3F2A9C');
    expect(props.issueDate).toBe('04.03.2027');
    expect(props.qrCodeUrl).toBe('data:image/png;base64,QR');
  });

  it('in production the QR code always opens the canonical domain', async () => {
    const id = '3f2a9c1e-5b7d-4e2f-9a1b-0c4d6e8f1a2b';
    vi.stubEnv('VERCEL_ENV', 'production');
    try {
      vi.mocked(getAuthSession).mockResolvedValueOnce({ user: { id, role: 'STUDENT' } } as any);
      vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({ id, name: 'Ana Popescu' } as any);
      vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([{ module: 0 }] as any);
      vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([
        { submittedAt: new Date('2027-03-04T09:00:00Z'), assignment: { module: 0 } },
      ] as any);

      const res = await GET(new NextRequest('https://quali-adept-certify-git-x.vercel.app/api/certificate'));
      expect(res.status).toBe(200);
      expect(vi.mocked(QRCode.toDataURL).mock.calls[0][0]).toBe(`https://certify.qualiadept.eu/verify/${id}`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('lets a trainer preview an unfinished course, dated today', async () => {
    vi.mocked(getAuthSession).mockResolvedValueOnce({
      user: { id: 't-1', name: 'Trainer', role: 'TRAINER' },
    } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({ id: 't-1', name: 'Trainer' } as any);
    vi.mocked(prisma.assignment.findMany).mockResolvedValueOnce([{ module: 0 }, { module: 1 }] as any);
    vi.mocked(prisma.submission.findMany).mockResolvedValueOnce([] as any);

    const res = await GET(new NextRequest('http://localhost:3000/api/certificate'));
    expect(res.status).toBe(200);
    const props = (vi.mocked(renderToStream).mock.calls[0][0] as any).props;
    expect(props.certificateId).toMatch(/^CERT-\d{4}-T1$/);
    expect(props.issueDate).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  });
});
