import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const SRC_DIR = path.join(ROOT_DIR, 'src');

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.d.ts')
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Layer 4 — Static Security & Privacy Gates', () => {
  const sourceFiles = collectSourceFiles(SRC_DIR);

  it('scans non-empty src/**/*.{ts,tsx} tree', () => {
    expect(sourceFiles.length).toBeGreaterThan(20);
  });

  it('forbids unsanitized dangerouslySetInnerHTML across all src files', () => {
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('dangerouslySetInnerHTML')) {
          const contextWindow = lines.slice(idx, idx + 4).join(' ');
          if (!contextWindow.includes('DOMPurify.sanitize(')) {
            violations.push(`${path.relative(ROOT_DIR, file)}:${idx + 1}`);
          }
        }
      });
    }

    expect(
      violations,
      `Found unsanitized dangerouslySetInnerHTML: ${violations.join(', ')}`
    ).toEqual([]);
  });

  it('writes JSON-LD only through JsonLd: nonce from the request, serializeJsonLd, no dangerouslySetInnerHTML', () => {
    const withJsonLd = sourceFiles
      .filter((file) => fs.readFileSync(file, 'utf8').includes('application/ld+json'))
      .map((file) => path.relative(ROOT_DIR, file).split(path.sep).join('/'));
    expect(withJsonLd).toEqual(['src/components/JsonLd.tsx']);

    const jsonLd = fs.readFileSync(path.join(SRC_DIR, 'components', 'JsonLd.tsx'), 'utf8');
    expect(jsonLd).toContain('{serializeJsonLd(data)}');
    expect(jsonLd).toContain('nonce={isValidNonce(nonce) ? nonce : undefined}');
    expect(jsonLd).not.toContain('dangerouslySetInnerHTML=');
  });

  it('forbids executable eval(), new Function(), document.write(), and raw .innerHTML assignments', () => {
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(ROOT_DIR, file);
      const lines = fs.readFileSync(file, 'utf8').split('\n');

      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        // Skip single-line comments
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

        // Allow regex pattern definitions inside dynamic-runner.ts that detect unsafe student code
        const isSecurityRegexRule =
          rel === 'src/lib/dynamic-runner.ts' && /^\{\s*pattern:\s*\//.test(trimmed);

        if (!isSecurityRegexRule) {
          if (/\beval\s*\(/.test(line)) {
            violations.push(`${rel}:${idx + 1} (eval)`);
          }
          if (/\bnew\s+Function\s*\(/.test(line)) {
            violations.push(`${rel}:${idx + 1} (new Function)`);
          }
        }

        if (/\bdocument\.write\s*\(/.test(line)) {
          violations.push(`${rel}:${idx + 1} (document.write)`);
        }

        // Allow escaped template-literal starter code shown to students in AssignmentWorkspace.tsx
        const isStarterTemplateSnippet =
          rel === 'src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx' &&
          line.includes('\\.innerHTML') ||
          (rel === 'src/app/[locale]/assignment/[id]/AssignmentWorkspace.tsx' &&
            line.includes('li.innerHTML = \\`'));

        if (!isStarterTemplateSnippet && /\.innerHTML\s*=/.test(line)) {
          violations.push(`${rel}:${idx + 1} (.innerHTML =)`);
        }
      });
    }

    expect(violations, `Unsafe DOM/eval patterns detected: ${violations.join(', ')}`).toEqual([]);
  });

  it('forbids unauthorized third-party analytics or ad-tracking SDKs', () => {
    const forbiddenTrackers = [
      /google-analytics\.com/i,
      /googletagmanager\.com/i,
      /\bfbq\s*\(/,
      /static\.hotjar\.com/i,
      /cdn\.mxpnl\.com/i,
      /cdn\.amplitude\.com/i,
      /cdn\.segment\.com/i,
    ];
    const violations: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(ROOT_DIR, file);
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenTrackers) {
        if (pattern.test(content)) {
          violations.push(`${rel} matched ${pattern}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces strict security headers in next.config.ts', () => {
    const nextConfigPath = path.join(ROOT_DIR, 'next.config.ts');
    const configContent = fs.readFileSync(nextConfigPath, 'utf8');

    expect(configContent).toContain("X-Content-Type-Options");
    expect(configContent).toContain("nosniff");
    expect(configContent).toContain("X-Frame-Options");
    expect(configContent).toContain("DENY");
    expect(configContent).toContain("Referrer-Policy");
    expect(configContent).toContain("no-referrer");
    expect(configContent).toContain("Permissions-Policy");
    expect(configContent).toContain("Content-Security-Policy");
    // The directives live in src/lib/csp.ts (pages get a nonce policy from src/proxy.ts).
    expect(configContent).toContain('STATIC_CONTENT_SECURITY_POLICY');
    const cspContent = fs.readFileSync(path.join(SRC_DIR, 'lib', 'csp.ts'), 'utf8');
    expect(cspContent).toContain("default-src 'self'");
    expect(cspContent).toContain("frame-ancestors 'none'");
  });

  it('enforces authentication and RBAC guards in src/proxy.ts for sensitive routes', () => {
    const proxyContent = fs.readFileSync(path.join(SRC_DIR, 'proxy.ts'), 'utf8');

    expect(proxyContent).toContain("'/trainer'");
    expect(proxyContent).toContain("'/admin'");
    expect(proxyContent).toContain("'/assignment'");
    expect(proxyContent).toContain("'/leaderboard'");
    expect(proxyContent).toContain("'/api/validate/static'");
    expect(proxyContent).toContain("token.role !== 'TRAINER'");
  });

  it('never trusts client-supplied role, isAdmin or isEnrolled in the NextAuth jwt callback', () => {
    const authContent = fs.readFileSync(path.join(SRC_DIR, 'lib', 'auth.ts'), 'utf8');

    expect(authContent).not.toMatch(/token\.(role|isAdmin|isEnrolled)\s*=\s*session\./);
    expect(authContent).toContain('refreshAccessClaims');
  });

  it('contains no hard-coded fallback secrets or enrollment codes in src', () => {
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content, path.relative(ROOT_DIR, file)).not.toContain('qualiadept-secret-key-2026');
      expect(content, path.relative(ROOT_DIR, file)).not.toContain('QASEPT26');
    }
  });

  it('keeps unauthenticated seed endpoints disabled', () => {
    for (const route of ['seed/route.ts', 'seed/modules/route.ts', 'seed/trainer/route.ts']) {
      const file = path.join(SRC_DIR, 'app', 'api', route);
      if (!fs.existsSync(file)) continue;
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/prisma\./);
      expect(content).toContain('status: 404');
    }
  });
});