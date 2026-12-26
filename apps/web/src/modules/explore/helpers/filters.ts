import {
  categoryOfType,
  cityNamed,
  DISCOVER_SORT,
  type EventCategory,
  TYPE_NAMES,
} from '@kataar/shared';
import { CATEGORIES } from '@/common/constants/categories';
import { LEVEL_WORDS, SETTING_NAMES } from '@/common/constants/visit';
import { languageName } from '@/common/helpers/languages';
import { PRICE_NAMES, SORT_NAMES } from '@/modules/explore/constants/filter-names';
import { type Price, PRICE } from '@/modules/explore/constants/filters';
import { describeDays } from '@/modules/explore/helpers/day-range';
import type { Filters } from '@/modules/explore/types/explore';
import type { ActiveFilter, FilterLabel } from '@/modules/explore/types/helpers';

export const NO_FILTERS: Filters = {
  q: '',
  category: null,
  type: null,
  city: null,
  when: null,
  price: null,
  language: null,
  setting: null,
  forChildren: false,
  level: null,
  picked: false,
  sort: DISCOVER_SORT.SOONEST,
};

export const findListCategory = ({
  category,
  type,
}: Pick<Filters, 'category' | 'type'>): EventCategory | null =>
  category ?? (type && categoryOfType(type));

/** The name to print for a city. An address can say anything, so it has to be one we know, or one with something on sale. */
export const findCityName = (
  city: string | null,
  citiesWithEvents: { name: string }[],
): string | null => {
  if (!city) {
    return null;
  }
  const isSameCity = ({ name }: { name: string }) => name.toLowerCase() === city.toLowerCase();
  return cityNamed(city)?.name ?? citiesWithEvents.find(isSameCity)?.name ?? null;
};

export const toMaxPriceMinor = (price: Price): number =>
  price === PRICE.FREE ? 0 : Number(price) * 100;

export const listActiveFilters = (filters: Filters): ActiveFilter[] => {
  const { q, category, type, city, when, level } = filters;
  return toActiveFilters(filters, [
    ['q', q ? `"${q}"` : null],
    ['category', category && CATEGORIES[category].many],
    ['type', type && TYPE_NAMES[type].many],
    ['city', city],
    ['when', describeDays(when)],
    ['level', level && LEVEL_WORDS[level].name],
    ...labelHiddenFilters(filters),
  ]);
};

export const listHiddenActiveFilters = (filters: Filters): ActiveFilter[] => {
  const { sort } = filters;
  return toActiveFilters(filters, [
    ...labelHiddenFilters(filters),
    ['sort', sort === NO_FILTERS.sort ? null : SORT_NAMES[sort]],
  ]);
};

const labelHiddenFilters = ({
  price,
  language,
  setting,
  forChildren,
  picked,
}: Filters): FilterLabel[] => [
  ['price', price && PRICE_NAMES[price]],
  ['language', language && languageName(language)],
  ['setting', setting && SETTING_NAMES[setting]],
  ['forChildren', forChildren ? 'For children' : null],
  ['picked', picked ? 'Picked by Kataar' : null],
];

const toActiveFilters = (filters: Filters, filterLabels: FilterLabel[]): ActiveFilter[] =>
  filterLabels.flatMap(([key, label]) =>
    label ? [{ key, label, filtersWithout: { ...filters, [key]: NO_FILTERS[key] } }] : [],
  );

export const clearFilters = (filters: Filters, toClear: ActiveFilter[]): Filters =>
  toClear.reduce((cleared, { key }) => ({ ...cleared, [key]: NO_FILTERS[key] }), filters);
