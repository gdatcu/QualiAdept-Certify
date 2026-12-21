import { describe, it, expect } from 'vitest';
import {
  canViewPortfolioCode,
  canViewAllPortfolioCode,
  getPortfolioCodePublicFrom,
  DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM,
} from '@/lib/portfolio-visibility';

const during = new Date('2026-12-21T12:00:00Z');
const after = new Date('2027-02-19T09:00:00Z');
const publicFrom = new Date(DEFAULT_PORTFOLIO_CODE_PUBLIC_FROM);
const none = new Set<number>();
const base = { module: 12, ownerId: 'owner', publicFrom };

describe('Layer 4 — Portfolio source code is not an answer key during the course', () => {
  it('hides code from anonymous visitors and from classmates who have not passed the session', () => {
    expect(canViewPortfolioCode({ ...base, viewer: null, viewerPassedModules: none, now: during })).toBe(false);
    expect(canViewPortfolioCode({ ...base, viewer: { id: 'mate', role: 'STUDENT' }, viewerPassedModules: new Set([10, 11]), now: during })).toBe(false);
  });

  it('shows code to the author, trainers, admins and classmates who passed that session', () => {
    expect(canViewPortfolioCode({ ...base, viewer: { id: 'owner', role: 'STUDENT' }, viewerPassedModules: none, now: during })).toBe(true);
    expect(canViewPortfolioCode({ ...base, viewer: { id: 't', role: 'TRAINER' }, viewerPassedModules: none, now: during })).toBe(true);
    expect(canViewPortfolioCode({ ...base, viewer: { id: 'a', role: 'STUDENT', isAdmin: true }, viewerPassedModules: none, now: during })).toBe(true);
    expect(canViewPortfolioCode({ ...base, viewer: { id: 'mate', role: 'STUDENT' }, viewerPassedModules: new Set([12]), now: during })).toBe(true);
  });

  it('passed modules never count for a visitor without an id', () => {
    expect(canViewPortfolioCode({ ...base, viewer: { role: 'STUDENT' }, viewerPassedModules: new Set([12]), now: during })).toBe(false);
  });

  it('makes all code public for everyone after Demo Day', () => {
    expect(canViewPortfolioCode({ ...base, viewer: null, viewerPassedModules: none, now: after })).toBe(true);
    expect(canViewAllPortfolioCode({ ownerId: 'owner', viewer: null, now: after, publicFrom })).toBe(true);
    expect(canViewAllPortfolioCode({ ownerId: 'owner', viewer: null, now: during, publicFrom })).toBe(false);
  });

  it('defaults to midnight Bucharest on 19 Feb 2027 and accepts a valid override', () => {
    expect(getPortfolioCodePublicFrom(undefined).toISOString()).toBe('2027-02-18T22:00:00.000Z');
    expect(getPortfolioCodePublicFrom('not-a-date').toISOString()).toBe('2027-02-18T22:00:00.000Z');
    expect(getPortfolioCodePublicFrom('2027-07-01T00:00:00Z').toISOString()).toBe('2027-07-01T00:00:00.000Z');
  });
});

describe('Layer 4 — The portfolio page passes code only through the visibility check', () => {
  it('never hands codePayload to the viewer unconditionally', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/app/[locale]/portfolio/[userId]/page.tsx'), 'utf8');
    expect(src).not.toContain('codePayload={item.codePayload}');
    expect(src).toContain('canViewPortfolioCode(');
  });
});
