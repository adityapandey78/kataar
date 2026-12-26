import {
  DISCOVER_SORT,
  type Discovery,
  indiaDay,
  type Json,
  MOST_OF_ORGANIZER,
  runningEventsPosition,
  summarizeDays,
} from '@kataar/shared';
import { shownEvents } from '../recording.ts';
import type { DiscoverQuestion, ListedEvent, ShownEvent } from '../types/explore.ts';
import type { Answer } from '../types/question.ts';
import { countChoices } from './counts.ts';
import { isOnBetween, matchesAlways, toFilters } from './filters.ts';
import { readQuestion } from './question.ts';

/** Of each day `perDay` at most, and there everybody has a place before one organizer has a third. */
const chooseOfDay = (events: ShownEvent[], day: string | null, perDay: number): ListedEvent[] => {
  const ofStore = new Map<string, number>();
  const early: ShownEvent[] = [];
  const late: ShownEvent[] = [];
  for (const event of events) {
    const nth = (ofStore.get(event.storeSlug) ?? 0) + 1;
    ofStore.set(event.storeSlug, nth);
    (nth > MOST_OF_ORGANIZER ? late : early).push(event);
  }
  const chosen = new Set([...early, ...late].slice(0, perDay));
  return events
    .filter((event) => chosen.has(event))
    .map((event) => ({ ...event, day, ofDay: events.length }));
};

/** What runs already stands at the end of the first day, or an exhibition would be on top for weeks. */
const bySoonest = (
  events: ShownEvent[],
  { from, perDay }: DiscoverQuestion,
  now: Date,
): ListedEvent[] => {
  const { startedBefore, standAt } = runningEventsPosition(from ?? undefined, now);
  const dayOf = ({ startsAt }: ShownEvent) =>
    startsAt < startedBefore ? null : indiaDay(startsAt);
  const placeOf = ({ startsAt }: ShownEvent) =>
    (startsAt < startedBefore ? standAt : startsAt).getTime();
  return [...Map.groupBy(events, dayOf)]
    .flatMap(([day, ofDay]) => chooseOfDay(ofDay, day, perDay))
    .toSorted((a, b) => placeOf(a) - placeOf(b));
};

const sortEvents = (events: ShownEvent[], question: DiscoverQuestion, now: Date): ListedEvent[] => {
  const withoutDays = () => events.map((event) => ({ ...event, day: null, ofDay: 0 }));
  switch (question.sort) {
    case DISCOVER_SORT.SOONEST:
      return bySoonest(events, question, now);
    case DISCOVER_SORT.PRICE:
      return withoutDays().toSorted(
        (a, b) => a.card.cheapest.priceMinor - b.card.cheapest.priceMinor,
      );
    case DISCOVER_SORT.NEW:
      return withoutDays().toSorted((a, b) => a.newness - b.newness);
  }
};

export const discover: Answer = ({ query, now }): Json<Discovery> => {
  const question = readQuestion(query);
  const { cursor, limit, from, to, sort } = question;
  const events = shownEvents(now).filter(matchesAlways(question));
  const filters = toFilters(question);
  const matching = events.filter(
    (event) => isOnBetween(event, from, to) && Object.values(filters).every((fits) => fits(event)),
  );
  const listed = sortEvents(matching, question, now);
  const page = listed.slice(cursor, cursor + limit);
  return {
    events: page.map(({ card }) => card),
    counts: cursor === 0 ? countChoices(events, filters, question, now) : null,
    days: sort === DISCOVER_SORT.SOONEST ? summarizeDays(page) : null,
    nextCursor: listed.length > cursor + limit ? String(cursor + limit) : null,
    now: now.toISOString(),
  };
};
