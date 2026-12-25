import { addressLine, type Coordinates } from '@kataar/shared';

export interface Place {
  name: string;
  address: string | null;
  city: string | null;
  coordinates: Coordinates | null;
}

/** Directions in Google Maps, which opens the app on a phone. A plain link: Google hears nothing until somebody presses it. */
export const mapsLink = ({ name, address, city, coordinates }: Place): string => {
  const destination = coordinates
    ? `${coordinates.latitude},${coordinates.longitude}`
    : [name, addressLine({ address, city })].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination })}`;
};
