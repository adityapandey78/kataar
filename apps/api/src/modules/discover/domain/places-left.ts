import { FEW_LEFT, type PlacesLeft } from '@kataar/shared';

export const placesLeft = (capacity: number, taken: number): PlacesLeft => {
  const left = capacity - taken;
  if (left <= 0) {
    return 'none';
  }
  return left <= capacity * FEW_LEFT ? 'few' : 'many';
};
