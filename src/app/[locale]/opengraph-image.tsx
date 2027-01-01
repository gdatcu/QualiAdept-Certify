import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { ogImageText } from '@/lib/seo';

// Preview image for links shared on LinkedIn, Slack, WhatsApp, X and others (1200x630), in the page's
// language (English for / and locale-less requests, Romanian for /ro). The text is drawn with Roboto from
// public/fonts, the same file as the PDF certificate: next/og's built-in font is Latin only, so ă, ș and ț
// would drop. A plain `alt` export is one string for every language, so the alt text comes from
// generateImageMetadata; that puts the image at /opengraph-image/card and /ro/opengraph-image/card (the
// pages' og:image tags point there).
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

type Params = { locale: string };

export async function generateImageMetadata({ params }: { params: Params | Promise<Params> }) {
  const { locale } = await params;
  return [{ id: 'card', alt: ogImageText(locale).alt, size, contentType }];
}

export default async function OpengraphImage({ params }: { params: Promise<Params> }) {
  const { locale } = await params;
  const text = ogImageText(locale);
  const roboto = await readFile(path.join(process.cwd(), 'public', 'fonts', 'Roboto-Regular.ttf'));
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '80px',
          background: '#09090b',
          color: '#f4f4f5',
          fontFamily: 'Roboto',
        }}
      >
        <div style={{ fontSize: 30, color: '#2dd4bf', letterSpacing: 4 }}>QUALIADEPT</div>
        <div style={{ fontSize: 80, marginTop: 16 }}>QualiAdept Certify</div>
        <div style={{ fontSize: 42, marginTop: 28, color: '#d4d4d8' }}>{text.course}</div>
        <div style={{ fontSize: 30, marginTop: 44, color: '#a1a1aa' }}>{text.facts}</div>
      </div>
    ),
    { ...size, fonts: [{ name: 'Roboto', data: roboto, style: 'normal', weight: 400 }] }
  );
}
