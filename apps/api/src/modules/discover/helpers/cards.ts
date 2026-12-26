import { sql } from 'drizzle-orm';
import { toBuyerPrice, type DiscoveredEvent, EVENT_STATUS, outingLevelOf } from '@kataar/shared';
import { openingAhead } from '@/common/db/event-times.js';
import { cheapestNow, nextTicketsAt } from '@/common/db/on-sale-now.js';
import {
  capacityOf,
  events,
  organization,
  posterOf,
  ticketTypes,
  venues,
} from '@/common/db/schema/index.js';
import type { MediaStorage } from '@/common/storage/media-storage.js';
import type { CardAvailability, CardRow } from '@/modules/discover/types/helpers.js';

// One currency per event, so its smallest is simply its currency
const currency = sql<string>`(select min(${ticketTypes.currency}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`;

/** What a card on Explore says about an event on sale. Asked of events with their venue and organization. */
export const cardColumns = (now: Date) => ({
  id: events.id,
  orgId: events.orgId,
  seriesId: events.seriesId,
  name: events.name,
  poster: posterOf(events),
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  status: sql<typeof EVENT_STATUS.ON_SALE>`${events.status}`,
  category: events.category,
  type: events.type,
  level: events.level,
  minAge: events.minAge,
  salesOpenAt: openingAhead(now),
  nextTicketsAt: nextTicketsAt(now),
  venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
  cheapest: { priceMinor: cheapestNow(now), currency },
  store: { name: organization.name, slug: organization.slug },
  capacity: capacityOf,
});

/** Only what a card needs, whatever else was asked for. */
export const toCard = (
  {
    id,
    name,
    poster,
    startsAt,
    endsAt,
    status,
    category,
    type,
    level,
    minAge,
    salesOpenAt,
    nextTicketsAt: next,
    venue,
    cheapest: price,
    store,
  }: CardRow,
  { left, series }: Pick<CardAvailability, 'left' | 'series'>,
  storage: MediaStorage,
): DiscoveredEvent => ({
  id,
  name,
  poster: storage.toPicture(poster),
  startsAt,
  endsAt,
  status,
  category,
  type,
  level: outingLevelOf({ category, type, level }),
  minAge,
  salesOpenAt,
  nextTicketsAt: next,
  venue,
  cheapest: { ...price, priceMinor: toBuyerPrice(price.priceMinor).priceMinor },
  store,
  left,
  series,
});
