/** What Vercel calls the address that a project keeps. Only the demo runs there. */
const VERCEL_HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** Only the server knows it; a page in the browser has `window.location`. */
export const WEB_URL =
  process.env.WEB_URL ?? (VERCEL_HOST ? `https://${VERCEL_HOST}` : 'http://localhost:3100');
