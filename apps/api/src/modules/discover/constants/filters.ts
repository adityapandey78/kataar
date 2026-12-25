import type { ValueOf } from '@kataar/shared';

/** The filters of a search. Every choice is counted without itself. */
export const DISCOVER_FILTER = {
  IN_CITY: 'inCity',
  OF_KIND: 'ofKind',
  IN_LANGUAGE: 'inLanguage',
  IN_SETTING: 'inSetting',
  FOR_THE_YOUNG: 'forTheYoung',
  OF_LEVEL: 'ofLevel',
  FOR_PRICE: 'forPrice',
} as const;
export type DiscoverFilter = ValueOf<typeof DISCOVER_FILTER>;
