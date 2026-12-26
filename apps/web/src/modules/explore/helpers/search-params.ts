import {
  ASKED_SETTINGS,
  DISCOVER_SORT,
  DISCOVER_SORTS,
  EVENT_CATEGORIES,
  EVENT_TYPES,
  LANGUAGES,
  MAX_SEARCH,
  OUTING_LEVELS,
} from '@kataar/shared';
import { parseRange } from '@/common/helpers/calendar';
import { toQueryString } from '@/common/helpers/query-string';
import { NAMED_DAYS, PRICES } from '@/modules/explore/constants/filters';
import type { Filters } from '@/modules/explore/types/explore';
import type { AddressParams } from '@/modules/explore/types/helpers';

const YES = 'yes';

/** Reads what stands behind the `?`. What it does not know is left out, so an old or mistyped link still opens. */
export const parseFilters = (params: AddressParams): Filters => {
  const read = (name: string) => {
    const value = params[name];
    return typeof value === 'string' ? value.trim().slice(0, MAX_SEARCH).trim() : '';
  };
  const type = findKnown(EVENT_TYPES, read('type'));
  return {
    q: read('q'),
    category: type ? null : findKnown(EVENT_CATEGORIES, read('category')),
    type,
    city: read('city') || null,
    when: findKnown(NAMED_DAYS, read('when')) ?? parseRange(read('from'), read('to')),
    price: findKnown(PRICES, read('price')),
    language: findKnown(LANGUAGES, read('language')),
    setting: findKnown(ASKED_SETTINGS, read('setting')),
    forChildren: read('children') === YES,
    level: findKnown(OUTING_LEVELS, read('level')),
    picked: read('picked') === YES,
    sort: findKnown(DISCOVER_SORTS, read('sort')) ?? DISCOVER_SORT.SOONEST,
  };
};

const findKnown = <T extends string>(list: readonly T[], value: string): T | null =>
  list.find((item) => item === value) ?? null;

export const writeFilters = (filters: Filters): string => {
  const { when, forChildren, picked, sort } = filters;
  const range = typeof when === 'string' ? null : when;
  return toQueryString({
    q: filters.q,
    category: filters.category,
    type: filters.type,
    city: filters.city,
    when: typeof when === 'string' && when,
    from: range?.from,
    to: range?.to,
    price: filters.price,
    language: filters.language,
    setting: filters.setting,
    children: forChildren && YES,
    level: filters.level,
    picked: picked && YES,
    sort: sort !== DISCOVER_SORT.SOONEST && sort,
  });
};
