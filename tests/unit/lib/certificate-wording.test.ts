import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

describe('PDF certificate wording matches what it is: a certificate of achievement for the course', () => {
  const tpl = read('src/components/CertificateTemplate.tsx');

  it('is titled Certificat de absolvire / Certificate of Achievement', () => {
    expect(tpl).toContain('CERTIFICAT DE ABSOLVIRE');
    expect(tpl).toContain('CERTIFICATE OF ACHIEVEMENT');
  });

  it('makes no certification or verification claims the platform does not back yet', () => {
    for (const claim of ['TECHNICAL MASTERY', 'COMPETENȚĂ TEHNICĂ', 'proudly certified', 'CERTIFIED COMPETENCIES', 'OFFICIAL VERIFIED', 'verify authenticity']) {
      expect(tpl, claim).not.toContain(claim);
    }
  });

  it('downloads under a matching file name', () => {
    expect(read('src/app/api/certificate/route.ts')).toContain('QualiAdept_Certificate_of_Achievement.pdf');
  });
});
