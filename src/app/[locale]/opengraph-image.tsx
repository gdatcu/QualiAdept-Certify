import { ImageResponse } from 'next/og';

// Preview image for links shared on LinkedIn, Slack, WhatsApp, X and others (1200x630).
export const alt = 'QualiAdept Certify - Automated Testing: TypeScript & Playwright';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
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
        }}
      >
        <div style={{ fontSize: 30, color: '#2dd4bf', letterSpacing: 4 }}>QUALIADEPT</div>
        <div style={{ fontSize: 80, marginTop: 16 }}>QualiAdept Certify</div>
        <div style={{ fontSize: 42, marginTop: 28, color: '#d4d4d8' }}>Automated Testing: TypeScript &amp; Playwright</div>
        <div style={{ fontSize: 30, marginTop: 44, color: '#a1a1aa' }}>20 sessions - real code - graded in Chromium</div>
      </div>
    ),
    size
  );
}
