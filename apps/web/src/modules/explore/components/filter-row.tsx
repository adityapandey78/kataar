'use client';
import { DaysFilter } from '@/common/components/days-filter';
import { Calendar, Pin, Rupee } from '@/common/components/icons';
import { Select } from '@/common/components/select';
import { type DayRange, todayIn } from '@/common/helpers/calendar';
import { SortSelect } from '@/modules/explore/components/sort-select';
import { PRICE_NAMES, WHEN_NAMES } from '@/modules/explore/helpers/filters';
import { type Filters, NAMED_DAYS, type NamedDays, type Price, PRICES } from '@/modules/explore/types';

const ANY = '';
const PRICE_OPTIONS = [{ value: ANY, label: 'Any price' }, ...PRICES.map((value) => ({ value, label: PRICE_NAMES[value] }))];
const WHEN_OPTIONS = [{ value: ANY, label: 'Any date' }, ...NAMED_DAYS.map((value) => ({ value, label: WHEN_NAMES[value] }))];

interface Props {
  filters: Filters;
  cities: string[];
  onChange(next: Filters): void;
}

export function FilterRow({ filters, cities, onChange }: Props) {
  const { city, price, sort } = filters;
  // An address may name a city in other letters, or one where nothing is on sale any more
  const known = city && cities.find((name) => name.toLowerCase() === city.toLowerCase());
  const all = city && !known ? [city, ...cities] : cities;
  const cityOptions = [{ value: ANY, label: 'Every city' }, ...all.map((name) => ({ value: name, label: name }))];
  return (
    <fieldset aria-label="Filters" className="explore-filters">
      <Select look="pill" icon={<Pin className="size-4" />} label="City" value={known || city || ANY} options={cityOptions} onChange={(value) => onChange({ ...filters, city: value || null })} />
      <DaysFilter
        icon={<Calendar className="size-4" />}
        label="When"
        min={todayIn()}
        options={WHEN_OPTIONS}
        value={filters.when ?? ANY}
        onChange={(when) => onChange({ ...filters, when: (when || null) as NamedDays | DayRange | null })}
      />
      <Select look="pill" icon={<Rupee className="size-4" />} label="Price" value={price ?? ANY} options={PRICE_OPTIONS} onChange={(value) => onChange({ ...filters, price: (value || null) as Price | null })} />
      <div className="ml-auto max-lg:hidden">
        <SortSelect value={sort} onChange={(next) => onChange({ ...filters, sort: next })} />
      </div>
    </fieldset>
  );
}
