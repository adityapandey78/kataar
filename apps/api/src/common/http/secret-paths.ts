/** The path behind it is the secret of a performer's link, of which we keep only a hash. */
export const GREETING_LINKS = '/v1/greeting-links/';

/** Whether whoever reads this path in a trace or a log could use what it opens. */
export const holdsSecret = (path: string | undefined): boolean =>
  path?.startsWith(GREETING_LINKS) ?? false;
