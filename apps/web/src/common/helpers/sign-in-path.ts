/** The sign-in page, returning to `returnTo` afterwards. */
export const signInPath = (storeSlug: string, returnTo: string) => `/${storeSlug}/sign-in?next=${encodeURIComponent(returnTo)}`;

/**
 * Where to go after signing in. `next` comes from the address bar, so anything that is not a path inside this store
 * is ignored: it could send someone who just signed in to a look-alike site.
 */
export function returnPath(storeSlug: string, next: string | null): string {
  const home = `/${storeSlug}`;
  if (!next) return home;
  const base = 'https://kataar.invalid';
  const url = URL.canParse(next, base) ? new URL(next, base) : null;
  const insideStore = url?.origin === base && (url.pathname === home || url.pathname.startsWith(`${home}/`));
  return insideStore ? url.pathname + url.search : home;
}
