/** The path behind it is the secret of a performer's link, of which we keep only a hash. */
export const GREETING_LINKS = '/v1/greeting-links/';

export const holdsSecret = (path: string | undefined): boolean =>
  path?.startsWith(GREETING_LINKS) ?? false;
