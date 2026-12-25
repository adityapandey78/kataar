import type { Json, TicketView } from '@kataar/shared';
import type { Place } from '@/common/helpers/maps-link';

/** Where the map leads: to the buyer's own gate if its place is known, else to the venue. */
export const wayIn = ({
  gate,
  event,
}: Pick<Json<TicketView>, 'gate' | 'event'>): {
  place: Place;
  of: string;
} => {
  const { venue: name, address, city } = event;
  return gate?.coordinates
    ? { place: { name, address, city, coordinates: gate.coordinates }, of: gate.name }
    : { place: { name, address, city, coordinates: event.coordinates }, of: name };
};
