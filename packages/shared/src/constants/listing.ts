import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const LISTING_POINT = {
  TYPE: 'type',
  POSTER: 'poster',
  ABOUT: 'about',
  ADDRESS: 'address',
  END: 'end',
  AGE: 'age',
  LANGUAGE: 'language',
  LEVEL: 'level',
  WEATHER: 'weather',
} as const;
export type ListingPoint = ValueOf<typeof LISTING_POINT>;
export const LISTING_POINTS = valuesOf(LISTING_POINT);
