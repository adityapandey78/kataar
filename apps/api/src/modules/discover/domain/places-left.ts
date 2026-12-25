import { FEW_LEFT, PLACES_LEFT, type PlacesLeft } from '@kataar/shared';

export const placesLeft = (capacity: number, taken: number): PlacesLeft => {
  const left = capacity - taken;
  if (left <= 0) {
    return PLACES_LEFT.NONE;
  }
  return left <= capacity * FEW_LEFT ? PLACES_LEFT.FEW : PLACES_LEFT.MANY;
};
