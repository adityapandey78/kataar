import { DISCOVER_SORT, EVENT_CATEGORY, SETTING, SHELF_NAME } from '@kataar/shared';
import type { SHELF_TITLES } from '@/common/constants/shelf-titles';
import { NAMED_DAY, PRICE } from '@/modules/explore/constants/filters';
import type { Filters } from '@/modules/explore/types/explore';

/** The list that "See all" of a shelf leads to. */
export const SHELF_FILTERS: Readonly<Record<keyof typeof SHELF_TITLES, Partial<Filters>>> = {
  [SHELF_NAME.WEEKEND]: { when: NAMED_DAY.WEEKEND },
  [SHELF_NAME.PICKED]: { picked: true },
  [SHELF_NAME.AFFORDABLE]: { price: PRICE.UP_TO_500 },
  [SHELF_NAME.FOR_CHILDREN]: { forChildren: true },
  [SHELF_NAME.NEXT_WEEKEND]: { when: NAMED_DAY.NEXT_WEEKEND },
  [SHELF_NAME.FRESH]: { sort: DISCOVER_SORT.NEW },
  [SHELF_NAME.FESTIVALS]: { category: EVENT_CATEGORY.FESTIVAL },
  [SHELF_NAME.OUTDOORS]: { setting: SETTING.OUTDOORS },
};
