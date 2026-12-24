const DAY_MS = 24 * 60 * 60 * 1000;
/** India has one timezone and no summer time. */
const INDIA_MS = 5.5 * 60 * 60 * 1000;

/**
 * What runs already stands at the end of the day a list begins with. By its start, an exhibition would be on top for weeks.
 * `since`: whatever started before this runs already. `at`: where it stands, among the starts of the others.
 */
export function whereRunningStands(from: Date | undefined, now: Date): { since: Date; at: Date } {
  const since = from && from > now ? from : now;
  const day = Math.floor((since.getTime() + INDIA_MS) / DAY_MS);
  return { since, at: new Date((day + 1) * DAY_MS - INDIA_MS) };
}
