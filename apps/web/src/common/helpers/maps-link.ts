import { addressLine } from '@kataar/shared';
import type { Place } from '@/common/types/helpers';

/** Directions in Google Maps, which opens the app on a phone. A plain link: Google hears nothing until somebody presses it. */
export const mapsLink = ({ name, address, city, coordinates }: Place): string => {
  const destination = coordinates
    ? `${coordinates.latitude},${coordinates.longitude}`
    : [name, addressLine({ address, city })].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination })}`;
};
