import { ROUTE } from '@/common/constants/routes';

/** A store's sign-in page, or the one of no store in particular, returning to `returnTo` afterwards. */
export const signInPath = (storeSlug: string | null, returnTo: string) =>
  `${storeSlug ? `/${storeSlug}` : ''}/sign-in?next=${encodeURIComponent(returnTo)}`;

/** The organizers' login page, returning to `returnTo` afterwards. */
export const loginPath = (returnTo: string) =>
  `${ROUTE.LOGIN}?next=${encodeURIComponent(returnTo)}`;

/** Where signing in without a store may lead. */
export const BUYER_HOMES = [ROUTE.EXPLORE, ROUTE.MY_TICKETS] as const;

/** Where logging in may lead: the organizer app first, and the invitation that made someone log in. */
export const ORGANIZER_HOMES = [ROUTE.DASHBOARD, ROUTE.INVITATIONS] as const;

/**
 * `next`, if it is one of `homes` or below it, else the first of them. `next` comes from the address bar, so it could
 * otherwise send someone who just signed in to a look-alike site.
 */
export const pathWithin = (
  homes: readonly [string, ...string[]],
  next: string | null | undefined,
): string => {
  const base = 'https://kataar.invalid';
  const url = next && URL.canParse(next, base) ? new URL(next, base) : null;
  const inside =
    url?.origin === base &&
    homes.some((home) => url.pathname === home || url.pathname.startsWith(`${home}/`));
  return inside ? url.pathname + url.search + url.hash : homes[0];
};

/** Next.js gives a repeated query parameter as a list; only a single one is meant. */
export const single = (value: string | string[] | undefined): string | null =>
  typeof value === 'string' ? value : null;
