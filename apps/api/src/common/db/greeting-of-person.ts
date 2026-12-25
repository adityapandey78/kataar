import { and, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import { PERSON_KIND } from '@/common/constants/people.js';
import { eventGreetings, eventPeople, events } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';

/** Joins a greeting with its performer, who has the name. */
export const isGreetingOfPerson = and(
  eq(eventPeople.eventId, eventGreetings.eventId),
  eq(eventPeople.id, eventGreetings.personId),
);

const inSmallLetters = sql`lower(${eventPeople.name})`;

/**
 * The greetings of an event, in a query that joins them with their performers: its own, and those for every date of its series from somebody
 * who is on this bill too. By the name, because an id counts for one event only.
 */
export const greetingsOf = (
  tx: Tx,
  { id, seriesId }: { id: string; seriesId: string | null },
): SQL | undefined => {
  const own = eq(eventGreetings.eventId, id);
  if (seriesId === null) {
    return own;
  }
  const dates = tx.select({ id: events.id }).from(events).where(eq(events.seriesId, seriesId));
  const onStage = tx
    .select({ name: inSmallLetters })
    .from(eventPeople)
    .where(and(eq(eventPeople.eventId, id), eq(eventPeople.kind, PERSON_KIND.PERFORMER)));
  return or(
    own,
    and(
      eventGreetings.onAllDates,
      inArray(eventGreetings.eventId, dates),
      inArray(inSmallLetters, onStage),
    ),
  );
};
