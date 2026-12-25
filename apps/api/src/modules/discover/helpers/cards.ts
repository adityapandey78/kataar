import { sql } from 'drizzle-orm';
import { asBuyerPays, type DiscoveredEvent, type OtherDates, type PlacesLeft } from '@kataar/shared';
import { openingAhead } from '@/common/db/event-times.js';
import { capacityOf, events, organization, posterOf, ticketTypes, venues } from '@/common/db/schema/index.js';
import type { MediaStorage } from '@/common/storage/media-storage.js';

/** The organizer's price, without the booking fee. Correlated, so that an event is one row however many prices it has. */
export const cheapest = sql<number>`(select min(${ticketTypes.priceMinor}) from ${ticketTypes} where ${ticketTypes.eventId} = ${events.id})`.mapWith(Number);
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
  status: sql<'on_sale'>`${events.status}`,
  category: events.category,
  type: events.type,
  salesOpenAt: openingAhead(now),
  venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
  cheapest: { priceMinor: cheapest, currency },
  store: { name: organization.name, slug: organization.slug },
  capacity: capacityOf,
});

type Row = Omit<DiscoveredEvent, 'poster' | 'left' | 'series'> & { poster: Parameters<MediaStorage['picture']>[0] };

/** What is counted for a card, and not read with it. */
export interface Counted {
  left: PlacesLeft;
  series: OtherDates | null;
}

/** Only what a card needs, whatever else was asked for. */
export const asCard = ({ id, name, poster, startsAt, endsAt, status, category, type, salesOpenAt, venue, cheapest: price, store }: Row, { left, series }: Counted, storage: MediaStorage): DiscoveredEvent => ({
  id, name, poster: storage.picture(poster), startsAt, endsAt, status, category, type, salesOpenAt, venue,
  cheapest: { ...price, priceMinor: asBuyerPays(price.priceMinor).priceMinor }, store, left, series,
});
