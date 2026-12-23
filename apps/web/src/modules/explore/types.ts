import type { DayRange } from '@/common/helpers/calendar';
import type { Discovery, DiscoverSort, EventCategory, Json } from '@kataar/shared';

export type Results = Json<Discovery>;

export const NAMED_DAYS = ['today', 'tomorrow', 'weekend', 'week'] as const;
export type NamedDays = (typeof NAMED_DAYS)[number];

export const PRICES = ['free', '500', '1000', '2500'] as const;
export type Price = (typeof PRICES)[number];

export interface Filters {
  q: string;
  category: EventCategory | null;
  city: string | null;
  when: NamedDays | DayRange | null;
  price: Price | null;
  sort: DiscoverSort;
}
