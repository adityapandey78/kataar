import { IS_DEMO } from '@/common/constants/demo';
import { ROUTE } from '@/common/constants/routes';

export const signInPath = (storeSlug: string | null, returnTo: string) =>
  `${storeSlug ? `/${storeSlug}` : ''}/sign-in?next=${encodeURIComponent(returnTo)}`;

export const loginPath = (returnTo: string) =>
  `${ROUTE.LOGIN}?next=${encodeURIComponent(returnTo)}`;

export const signupPath = (returnTo: string) =>
  `${ROUTE.SIGNUP}?next=${encodeURIComponent(returnTo)}`;

/** Whoever has an account goes on from there. */
export const openStorePath = (isSignedIn: boolean) =>
  isSignedIn && !IS_DEMO ? ROUTE.WELCOME : ROUTE.SIGNUP;

export const BUYER_HOMES = [ROUTE.EXPLORE, ROUTE.MY_TICKETS] as const;

export const ORGANIZER_HOMES = [ROUTE.DASHBOARD, ROUTE.INVITATIONS] as const;

/** `next` comes from the address bar, so it could otherwise send someone who just signed in to a look-alike site. */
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
export const firstValue = (value: string | string[] | undefined): string | null =>
  typeof value === 'string' ? value : null;
