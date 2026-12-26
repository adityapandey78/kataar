import { coordinatesOf } from '@/common/db/coordinates.js';
import { isCancelled } from '@/common/db/event-times.js';
import { events, venues } from '@/common/db/schema/index.js';

/** What a ticket says about its event. Asked of events with their venue. */
export const ticketEventColumns = {
  id: events.id,
  name: events.name,
  category: events.category,
  type: events.type,
  isPass: events.isPass,
  startsAt: events.startsAt,
  endsAt: events.endsAt,
  endIsGuess: events.endIsGuess,
  doorsAt: events.doorsAt,
  bring: events.bring,
  openingHours: events.openingHours,
  venue: venues.name,
  city: venues.city,
  address: venues.address,
  coordinates: coordinatesOf(venues),
  timezone: venues.timezone,
  cancelled: isCancelled,
};
