import { DAY_MS, endOf, EVENT_STATUS, MINUTE_MS } from '@kataar/shared';
import buyerAnswers from './data/buyer.json' with { type: 'json' };
import recordedEvents from './data/events.json' with { type: 'json' };
import organizerAnswers from './data/organizer.json' with { type: 'json' };
import recordedPlaces from './data/places.json' with { type: 'json' };
import { found } from './helpers/refusal.ts';
import { moveDates } from './helpers/move-dates.ts';
import { SIDE, type Side } from './constants/demo.ts';
import type { DemoEvent, ShownEvent } from './types/explore.ts';
import type { Places, RecordedEvent } from './types/recording.ts';

const EVENTS = recordedEvents as unknown as Record<string, RecordedEvent>;
export const PLACES = recordedPlaces as unknown as Places;
export const RECORDED_AT = new Date(PLACES.recordedAt);

const EVENT_IDS = Object.keys(EVENTS);
const PICKED = new Set(PLACES.picked);
const NEWNESS = new Map(PLACES.newest.map((id, nth) => [id, nth]));
const STORE_OF = new Map(
  Object.entries(PLACES.stores).flatMap(([slug, { events }]) => events.map((id) => [id, slug])),
);

export const asOfNow = <T>(recorded: T, now: Date): T => moveDates(recorded, RECORDED_AT, now);

/** What the API answered to this person. Undefined: nobody asked it then. */
const ANSWERS: Record<Side, object> = {
  [SIDE.BUYER]: buyerAnswers,
  [SIDE.ORGANIZER]: organizerAnswers,
};

export const answerTo = (side: Side, path: string): unknown => ANSWERS[side][path as never];

/** What sales open on has opened, and what begins has begun, also when nobody records it again. */
const asItStands = (event: RecordedEvent, now: Date): RecordedEvent => {
  const hasPassed = (at: string | null) => at !== null && Date.parse(at) <= now.getTime();
  const { startsAt, endsAt } = event.details;
  const lastsDays = Date.parse(endOf(event.details)) - Date.parse(startsAt) > DAY_MS;
  const isOver = hasPassed(lastsDays ? endsAt : startsAt);
  const opened = <
    T extends Pick<RecordedEvent['details'], 'salesOpenAt' | 'nextTicketsAt' | 'status'>,
  >(
    seen: T,
  ): T => ({
    ...seen,
    salesOpenAt: hasPassed(seen.salesOpenAt) ? null : seen.salesOpenAt,
    nextTicketsAt: hasPassed(seen.nextTicketsAt) ? null : seen.nextTicketsAt,
    status: isOver ? EVENT_STATUS.CLOSED : seen.status,
  });
  return {
    ...event,
    details: { ...opened(event.details), now: now.toISOString() },
    card: event.card && opened(event.card),
  };
};

let latest: { minute: number; events: Map<string, DemoEvent> } | null = null;

/** Kept for a minute: moving the dates of two megabytes takes a moment. */
const eventsAt = (now: Date): Map<string, DemoEvent> => {
  const minute = Math.floor(now.getTime() / MINUTE_MS);
  if (latest?.minute !== minute) {
    const events = EVENT_IDS.map((id, place): [string, DemoEvent] => {
      const event = asItStands(asOfNow(EVENTS[id]!, now), now);
      const storeSlug = event.card?.store.slug ?? STORE_OF.get(id) ?? '';
      return [id, { ...event, id, place, storeSlug, startsAt: new Date(event.details.startsAt) }];
    });
    latest = { minute, events: new Map(events) };
  }
  return latest.events;
};

export const findEvent = (id: string | undefined, now: Date): DemoEvent =>
  found(eventsAt(now).get(id ?? ''));

/** By its place in the recording. */
export const eventAtPlace = (place: number, now: Date): DemoEvent | undefined =>
  eventsAt(now).get(EVENT_IDS[place] ?? '');

export const placeOf = (id: string | undefined, now: Date): number => findEvent(id, now).place;

/** All of Explore, the soonest first. */
export const shownEvents = (now: Date): ShownEvent[] =>
  PLACES.explore.flatMap((id) => {
    const event = findEvent(id, now);
    const { card } = event;
    return card && card.status !== EVENT_STATUS.CLOSED
      ? { ...event, card, isPicked: PICKED.has(id), newness: NEWNESS.get(id) ?? Infinity }
      : [];
  });
