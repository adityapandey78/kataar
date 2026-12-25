import { and, eq, gt, isNull, ne, not, sql } from 'drizzle-orm';
import { EVENT_STATUS } from '@kataar/shared';
import { oneRow } from '@/common/db/db.js';
import { isOver } from '@/common/db/event-times.js';
import { events, eventSections, placesOf, venueSections } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import type { EventTimes, SharedSection } from '@/modules/catalog/types/domain.js';

/**
 * Whoever changes a series waits here for the one before. In a statement of its own, so that the next one also sees the dates which that one
 * added. All of its rows, in the order of their ids: the first date, which it is named after, may have been deleted as a draft.
 */
export const lockSeries = async (tx: Tx, seriesId: string): Promise<void> => {
  await tx
    .select({ id: events.id })
    .from(events)
    .where(eq(events.seriesId, seriesId))
    .orderBy(events.id)
    .for('no key update');
};

/** A pass is no date, and what is cancelled does not come. */
export const isComingDateOf = (seriesId: string, now: Date) =>
  and(
    eq(events.seriesId, seriesId),
    eq(events.isPass, false),
    isNull(events.cancelledAt),
    gt(events.startsAt, now),
  );

/** A new id for one more event of a series. It ends like that of the first, and the drawn poster is made of that end, so all of them look alike wherever they show. */
export const newIdInSeries = (seriesId: string) =>
  sql<string>`(left(uuidv7()::text, 24) || right(${seriesId}::text, 12))::uuid`;

/** One more draft like the event for each of `times`. */
export const insertDrafts = async (
  tx: Tx,
  eventId: string,
  seriesId: string,
  times: EventTimes[],
): Promise<{ id: string; startsAt: Date }[]> => {
  // What Kataar has said against the event is copied too, so that nobody gets around it with one more date. That somebody picked it is not:
  // nobody has seen this one, and it can become anything before it is published
  const {
    id: _id,
    createdAt: _createdAt,
    ...copied
  } = oneRow(await tx.select().from(events).where(eq(events.id, eventId)));
  return tx
    .insert(events)
    .values(
      times.map((timesOfDate) => ({
        ...copied,
        ...timesOfDate,
        id: newIdInSeries(seriesId),
        endIsGuess: copied.endIsGuess && timesOfDate.endsAt !== null,
        status: EVENT_STATUS.DRAFT,
        publishedAt: null,
        stoppedBecause: null,
        statusBeforeStop: null,
        cancelledAt: null,
        pickedAt: null,
      })),
    )
    .returning({ id: events.id, startsAt: events.startsAt });
};

/** What else its series has and is not cancelled, drafts too. */
export const findOthersNotCancelled = (tx: Tx, eventId: string, seriesId: string) =>
  tx
    .select({ isPass: events.isPass })
    .from(events)
    .where(and(eq(events.seriesId, seriesId), ne(events.id, eventId), isNull(events.cancelledAt)));

/** The sections that both a pass and a date sell, of all that is published and not over or cancelled. */
export const findSharedSections = (
  tx: Tx,
  seriesId: string,
  now: Date,
): Promise<SharedSection[]> => {
  const placesForPasses = sql<number>`sum(${placesOf}) filter (where ${events.isPass})`.mapWith(
    Number,
  );
  const placesForDate = sql<number>`max(${placesOf}) filter (where not ${events.isPass})`.mapWith(
    Number,
  );
  return tx
    .select({
      name: venueSections.name,
      capacity: venueSections.capacity,
      placesForPasses,
      placesForDate,
    })
    .from(events)
    .innerJoin(eventSections, eq(eventSections.eventId, events.id))
    .innerJoin(venueSections, eq(venueSections.id, eventSections.sectionId))
    .where(
      and(
        eq(events.seriesId, seriesId),
        ne(events.status, EVENT_STATUS.DRAFT),
        isNull(events.cancelledAt),
        not(isOver(now)),
      ),
    )
    .groupBy(venueSections.id)
    .having(sql`bool_or(${events.isPass}) and not bool_and(${events.isPass})`)
    .orderBy(venueSections.id);
};
