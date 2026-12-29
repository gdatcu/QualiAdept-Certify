import { describe, it, expect } from 'vitest';
import {
  GITHUB_SIGN_IN_SCOPE,
  GITHUB_SYNC_SCOPE,
  canWritePublicRepos,
  parseGrantedScopes,
} from '@/lib/github-scopes';

const WRITE_OR_ADMIN = /(^|:)(repo|public_repo|delete_repo|workflow)$|^(write|admin):/;

describe('GitHub OAuth scopes', () => {
  it('sign-in asks for exactly read:user and user:email', () => {
    expect(GITHUB_SIGN_IN_SCOPE.split(' ')).toEqual(['read:user', 'user:email']);
  });

  it('sign-in asks for no write or admin scope', () => {
    for (const scope of GITHUB_SIGN_IN_SCOPE.split(' ')) {
      expect(scope, scope).not.toMatch(WRITE_OR_ADMIN);
    }
  });

  it('the opt-in sync scope adds only public_repo', () => {
    expect(GITHUB_SYNC_SCOPE.split(' ')).toEqual(['read:user', 'user:email', 'public_repo']);
  });

  it('parses the X-OAuth-Scopes header', () => {
    expect(parseGrantedScopes(null)).toBeNull();
    expect(parseGrantedScopes(undefined)).toBeNull();
    expect(parseGrantedScopes('')).toEqual([]);
    expect(parseGrantedScopes('read:user, user:email')).toEqual(['read:user', 'user:email']);
    expect(parseGrantedScopes(' public_repo,read:user ,, ')).toEqual(['public_repo', 'read:user']);
  });

  it('knows which scopes can write to public repositories', () => {
    expect(canWritePublicRepos(null)).toBeNull();
    expect(canWritePublicRepos([])).toBe(false);
    expect(canWritePublicRepos(['read:user', 'user:email'])).toBe(false);
    expect(canWritePublicRepos(['repo:status', 'repo:invite', 'read:repo_hook'])).toBe(false);
    expect(canWritePublicRepos(['public_repo', 'read:user'])).toBe(true);
    expect(canWritePublicRepos(['repo', 'user'])).toBe(true);
  });
});
