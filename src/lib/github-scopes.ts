/**
 * GitHub OAuth scopes used by QualiAdept Certify.
 *
 * Sign-in asks only for the learner's profile and e-mail address. It never asks for write access:
 * `public_repo` would let the app create, change and delete content in every public repository of
 * the learner. The only code that writes to GitHub is the opt-in "Sync to GitHub" action in the
 * assignment workspace (`/api/github/sync` -> `github-sync.ts`): when GitHub refuses a sync for lack
 * of scope, its "Re-authenticate with GitHub" button asks for GITHUB_SYNC_SCOPE, so write access is
 * granted only by learners who choose to sync.
 *
 * GitHub keeps the scopes a learner has already granted to the app: a sign-in that asks for fewer
 * scopes shows no consent screen and still receives a token with every scope granted before.
 * Learners who signed in while `public_repo` was requested therefore keep it (and the sync keeps
 * working for them) until they revoke the app at https://github.com/settings/applications; their next
 * sign-in then shows the read-only consent screen once.
 */
export const GITHUB_SIGN_IN_SCOPE = 'read:user user:email';

/**
 * Only for the opt-in sync: the workspace's re-authenticate button passes it to
 * signIn('github', ..., { scope }) (next-auth uses the query scope over the provider's), never sign-in.
 */
export const GITHUB_SYNC_SCOPE = `${GITHUB_SIGN_IN_SCOPE} public_repo`;

/** Scopes that allow creating and committing to the learner's public repositories. */
const REPO_WRITE_SCOPES: readonly string[] = ['public_repo', 'repo'];

/**
 * Parses GitHub's `X-OAuth-Scopes` response header (for example "read:user, user:email").
 * Returns null when the header is missing, i.e. the token's scopes are unknown.
 */
export function parseGrantedScopes(header: string | null | undefined): string[] | null {
  if (header === null || header === undefined) return null;
  return header
    .split(',')
    .map((scope) => scope.trim())
    .filter((scope) => scope.length > 0);
}

/**
 * true or false when the token's scopes are known; null when GitHub didn't send them
 * (then the write calls themselves decide, as before).
 */
export function canWritePublicRepos(scopes: string[] | null): boolean | null {
  if (scopes === null) return null;
  return scopes.some((scope) => REPO_WRITE_SCOPES.includes(scope));
}
