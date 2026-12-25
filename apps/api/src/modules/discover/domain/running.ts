import { indiaDay, startOfIndiaDay } from '@kataar/shared';

/**
 * What runs already stands at the end of the day a list begins with. By its start, an exhibition would be on top for weeks.
 * `since`: whatever started before this runs already. `at`: where it stands, among the starts of the others: before what begins at midnight.
 */
export const runningEventsPosition = (
  from: Date | undefined,
  now: Date,
): { since: Date; at: Date } => {
  const since = from && from > now ? from : now;
  return { since, at: new Date(startOfIndiaDay(indiaDay(since), 1).getTime() - 1) };
};
