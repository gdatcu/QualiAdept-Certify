import { NextRequest, NextResponse } from 'next/server';
import React from 'react';
import path from 'path';
import fs from 'fs';
import QRCode from 'qrcode';
import { renderToStream } from '@react-pdf/renderer';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import CertificateTemplate from '@/components/CertificateTemplate';
import {
  CERTIFICATE_COURSE_NAME,
  DEFAULT_CERTIFICATE_NAME,
  certificateIdFor,
  formatCertificateDate,
  getCompletion,
  verificationUrl,
} from '@/lib/certificate';
import { SITE_URL, isIndexable } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await getAuthSession();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized: Please sign in to download your certificate.' },
        { status: 401 }
      );
    }

    // Fetch user details
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Every active session passed (the same rule as the verification page, src/lib/certificate.ts)
    const completion = await getCompletion(dbUser.id);
    const totalRequiredModules = completion.totalModules || 20;

    if (!completion.completed && session.user.role !== 'TRAINER') {
      return NextResponse.json(
        {
          error:
            'Forbidden: Certificate is locked until all curriculum modules are 100% completed.',
        },
        { status: 403 }
      );
    }

    const studentName = dbUser.name || session.user.name || DEFAULT_CERTIFICATE_NAME;

    // Issue date = the day the last session was first passed, so downloading the PDF again never
    // changes the date or the ID. A trainer's preview of an unfinished course uses today.
    const issuedAt = completion.completedAt ?? new Date();
    const issueDateFormatted = formatCertificateDate(issuedAt);
    const certificateId = certificateIdFor(dbUser.id, issuedAt);

    // The QR code opens the public verification page (/verify/<id>). Production always prints the
    // canonical domain, even when the PDF is downloaded through another host name.
    const origin = isIndexable() ? SITE_URL : req.nextUrl?.origin || SITE_URL;
    const qrTarget = verificationUrl(origin, dbUser.id);
    let qrCodeDataUri = '';
    try {
      qrCodeDataUri = await QRCode.toDataURL(qrTarget, {
        margin: 1,
        width: 140,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
    } catch (qrErr) {
      console.error('Error generating certificate QR code:', qrErr);
    }

    // Read logo image into base64 data URI for crisp PDF embedding
    const logoPath = path.join(process.cwd(), 'public', 'logo.jpg');
    let logoDataUri = '';
    if (fs.existsSync(logoPath)) {
      const logoBuffer = fs.readFileSync(logoPath);
      logoDataUri = `data:image/jpeg;base64,${logoBuffer.toString('base64')}`;
    }

    // Read trainer signature image if available
    const signaturePath = path.join(process.cwd(), 'public', 'signatures', 'trainer-signature.png');
    let signatureDataUri = '';
    if (fs.existsSync(signaturePath)) {
      const sigBuffer = fs.readFileSync(signaturePath);
      signatureDataUri = `data:image/png;base64,${sigBuffer.toString('base64')}`;
    }

    // Render PDF stream using @react-pdf/renderer
    const pdfStream = await renderToStream(
      React.createElement(CertificateTemplate, {
        studentName,
        courseName: CERTIFICATE_COURSE_NAME,
        issueDate: issueDateFormatted,
        certificateId,
        logoUrl: logoDataUri || undefined,
        qrCodeUrl: qrCodeDataUri || undefined,
        signatureUrl: signatureDataUri || undefined,
        mentorName: 'DATCU GEORGE-CRISTIAN',
        companyName: 'QUALIADEPT',
        passedModulesCount: totalRequiredModules,
        totalModulesCount: totalRequiredModules,
      }) as unknown as Parameters<typeof renderToStream>[0]
    );

    // Convert NodeJS ReadableStream to Web ReadableStream for NextResponse
    const webStream = new ReadableStream({
      start(controller) {
        pdfStream.on('data', (chunk) => controller.enqueue(chunk));
        pdfStream.on('end', () => controller.close());
        pdfStream.on('error', (err) => controller.error(err));
      },
    });

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="QualiAdept_Certificate_of_Achievement.pdf"',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error generating PDF certificate:', message);
    return NextResponse.json(
      { error: 'Failed to generate certificate', details: message },
      { status: 500 }
    );
  }
}
