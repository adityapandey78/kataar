import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { WEB_URL } from '@/common/constants/web-url';

/**
 * Behind a sign-in, or only for whoever got the link. Lists that nobody should find stay open to robots, which have to read
 * there that they are not wanted. So does the page behind a performer's link, which somebody may post where robots find it.
 */
const PRIVATE_PAGES = [
  'dashboard',
  'tickets',
  'sign-in',
  'login',
  'welcome',
  'invitations',
  'forgot-password',
  'reset-password',
];
const PRIVATE_STORE_PAGES = ['/*/checkout/', '/*/tickets', '/*/sign-in'];

const robots = async (): Promise<MetadataRoute.Robots> => {
  await connection();
  // The whole word, because a store may be called "tickets-in-goa"
  const privatePaths = PRIVATE_PAGES.flatMap((page) => [`/${page}$`, `/${page}/`, `/${page}?`]);
  return {
    rules: { userAgent: '*', disallow: [...privatePaths, ...PRIVATE_STORE_PAGES] },
    sitemap: `${WEB_URL}/sitemap.xml`,
  };
};

export default robots;
