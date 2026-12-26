import { and, asc, desc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { events, organization, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { singular } from '@/modules/discover/domain/search-terms.js';
import { MOST_OF_EACH } from '@/modules/discover/domain/suggestions.js';
import {
  countOfSeries,
  hasWord,
  isInCity,
  isOnExplore,
  nthOfSeries,
} from '@/modules/discover/helpers/on-explore.js';
import type { TypedWords } from '@/modules/discover/types/repositories.js';

/** Those in the city first. */
export const findEventsNamed = async (tx: Tx, typed: TypedWords, now: Date) => {
  const isThere =
    typed.city === undefined
      ? sql<boolean>`true`
      : sql<boolean>`coalesce(${isInCity(typed.city)}, false)`;
  const named = tx
    .select({
      id: events.id,
      name: events.name,
      posterId: events.posterId,
      posterWidth: events.posterWidth,
      posterHeight: events.posterHeight,
      startsAt: events.startsAt,
      city: sql<string | null>`${venues.city}`.as('city'),
      timezone: venues.timezone,
      slug: organization.slug,
      isThere: isThere.as('is_there'),
      nth: nthOfSeries().as('nth'),
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(isOnExplore(now), isMeant(tx, events.name, typed)))
    .as('one');
  const rows = await tx
    .select()
    .from(named)
    .where(eq(named.nth, 1))
    .orderBy(desc(named.isThere), asc(named.startsAt), asc(named.id))
    .limit(MOST_OF_EACH);
  return rows.map(
    ({ id, name, posterId, posterWidth, posterHeight, startsAt, city, timezone, slug }) => ({
      id,
      name,
      poster: { id: posterId, width: posterWidth, height: posterHeight },
      startsAt,
      venue: { city, timezone },
      store: { slug },
    }),
  );
};

export const findStoresNamed = (tx: Tx, words: string[], now: Date) =>
  tx
    .select({ name: organization.name, slug: organization.slug, events: countOfSeries })
    .from(events)
    .innerJoin(organization, eq(organization.id, events.orgId))
    .where(and(isOnExplore(now), isCalled(organization.name, words)))
    .groupBy(organization.id)
    .orderBy(desc(countOfSeries), asc(organization.name))
    .limit(MOST_OF_EACH);

/** One name on the bill of an event. */
const performer = sql`performer`;

/** The same person at two organizers is written in two ways, so capitals do not count. */
export const findPerformersNamed = (tx: Tx, typed: TypedWords, now: Date) =>
  tx
    .select({ name: sql<string>`min(${performer})`, events: countOfSeries })
    .from(events)
    .innerJoin(sql`unnest(${events.performerNames}) performer`, isMeant(tx, performer, typed))
    .where(isOnExplore(now))
    .groupBy(sql`lower(${performer})`)
    .orderBy(desc(countOfSeries), sql`lower(${performer})`)
    .limit(MOST_OF_EACH);

/** "Raga pune" is a raga in Pune, or one with Pune in its name, and "Pune" alone is only the latter. */
const isMeant = (
  tx: Tx,
  name: AnyPgColumn | SQL,
  { words, otherWords, typedCity }: TypedWords,
): SQL | undefined => {
  if (typedCity === undefined || otherWords.length === 0) {
    return isCalled(name, words);
  }
  // Not a join: the row security of venues would be asked for every event that has names
  const inTypedCity = inArray(
    events.venueId,
    tx.select({ id: venues.id }).from(venues).where(isInCity(typedCity)),
  );
  return or(isCalled(name, words), and(isCalled(name, otherWords), inTypedCity));
};

/** As the search does it: "treks" finds "Fort Trek". */
const isCalled = (name: AnyPgColumn | SQL, words: string[]) =>
  and(...words.map((word) => hasWord(name, singular(word))));
