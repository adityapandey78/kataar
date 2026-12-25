import { STORE_SLUG_PROBLEM, type StoreSlugProblem } from '../constants/store-slug.ts';

/** A store lives at `/<slug>`, so a store may not take the address of one of our own pages, now or later. */
const RESERVED_SLUGS = new Set([
  'about',
  'account',
  'activities',
  'admin',
  'api',
  'app',
  'artists',
  'assets',
  'billing',
  'blog',
  'buyers',
  'categories',
  'checkout',
  'cities',
  'collections',
  'contact',
  'create',
  'dashboard',
  'demo',
  'discover',
  'docs',
  'events',
  'explore',
  'favicon',
  'festivals',
  'forgot-password',
  'greeting',
  'help',
  'home',
  'icon',
  'invitations',
  'kataar',
  'legal',
  'login',
  'logout',
  'new',
  'orders',
  'organizer',
  'organizers',
  'outdoors',
  'performers',
  'picks',
  'pricing',
  'privacy',
  'public',
  'reset-password',
  'robots',
  'scan',
  'search',
  'security',
  'series',
  'settings',
  'shows',
  'sign-in',
  'sign-up',
  'signin',
  'signup',
  'sitemap',
  'static',
  'status',
  'store',
  'support',
  'terms',
  'tickets',
  'venues',
  'wallet',
  'weekend',
  'welcome',
  'www',
]);

const MAX_LENGTH = 40;
const SHAPE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Why this cannot be a store's address, or null when it can. Whether another store has it, only the API knows. */
export const storeSlugProblem = (slug: string): StoreSlugProblem | null => {
  if (!SHAPE.test(slug)) {
    return STORE_SLUG_PROBLEM.INVALID;
  }
  return RESERVED_SLUGS.has(slug) ? STORE_SLUG_PROBLEM.RESERVED : null;
};

/** An address to start from. Empty when the name has no Latin letters or digits. */
export const suggestStoreSlug = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, MAX_LENGTH)
    .replace(/^-+|-+$/g, '');
