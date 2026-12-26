import type { MapsLinkProps } from '@/common/types/components';
import type { Ticket } from '@/modules/tickets/types/tickets';

export const entranceDirections = ({
  gate,
  event,
}: Pick<Ticket, 'gate' | 'event'>): MapsLinkProps => {
  const { venue: name, address, city } = event;
  if (gate?.coordinates) {
    return {
      place: { name, address, city, coordinates: gate.coordinates },
      placeLabel: gate.name,
    };
  }
  return { place: { name, address, city, coordinates: event.coordinates }, placeLabel: name };
};
