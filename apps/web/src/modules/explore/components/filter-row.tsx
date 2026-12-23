'use client';
import { useEffect, useRef, useState } from 'react';
import { DateRangePicker } from '@/common/components/date-picker';
import { Select } from '@/common/components/select';
import { todayIn } from '@/common/helpers/calendar';
import { SortSelect } from '@/modules/explore/components/sort-select';
import { PRICE_NAMES, WHEN_NAMES } from '@/modules/explore/helpers/filters';
import { type Filters, NAMED_DAYS, type NamedDays, type Price, PRICES } from '@/modules/explore/types';

const ANY = '';
const DATES = 'dates';
const PRICE_OPTIONS = [{ value: ANY, label: 'Any price' }, ...PRICES.map((value) => ({ value, label: PRICE_NAMES[value] }))];
const WHEN_OPTIONS = [{ value: ANY, label: 'Any date' }, ...NAMED_DAYS.map((value) => ({ value, label: WHEN_NAMES[value] })), { value: DATES, label: 'Choose dates' }];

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
      <Select look="pill" label="City" value={known || city || ANY} options={cityOptions} onChange={(value) => onChange({ ...filters, city: value || null })} />
      <When when={filters.when} onChange={(when) => onChange({ ...filters, when })} />
      <Select look="pill" label="Price" value={price ?? ANY} options={PRICE_OPTIONS} onChange={(value) => onChange({ ...filters, price: (value || null) as Price | null })} />
      <div className="ml-auto max-lg:hidden">
        <SortSelect value={sort} onChange={(next) => onChange({ ...filters, sort: next })} />
      </div>
    </fieldset>
  );
}

/** A list of the usual days. "Choose dates" turns it into a calendar, and a calendar without dates turns back. */
function When({ when, onChange }: { when: Filters['when']; onChange(when: Filters['when']): void }) {
  const place = useRef<HTMLDivElement>(null);
  const [choosing, setChoosing] = useState(false);
  const range = when !== null && typeof when !== 'string' ? when : null;
  const calendar = choosing || range !== null;

  useEffect(() => {
    if (choosing && !place.current?.querySelector(':popover-open')) place.current?.querySelector('button')?.click();
  }, [choosing]);
  useEffect(() => {
    const element = place.current;
    if (!calendar || !element) return;
    // A popup's own events do not travel up, but they can be caught on the way down
    const toggled = (event: Event) => {
      const open = (event as ToggleEvent).newState === 'open';
      // Open again with dates set, it must also outlast "Clear"
      setChoosing(open);
      if (open) return;
      // What had the keyboard may just have been replaced
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) element.querySelector('button')?.focus();
      });
    };
    element.addEventListener('toggle', toggled, true);
    return () => element.removeEventListener('toggle', toggled, true);
  }, [calendar]);

  return (
    <div ref={place} className="min-w-0">
      {calendar ? (
        <DateRangePicker look="pill" label="Dates" placeholder="Choose dates" min={todayIn()} value={range} onChange={onChange} />
      ) : (
        <Select
          look="pill"
          label="When"
          value={typeof when === 'string' ? when : ANY}
          options={WHEN_OPTIONS}
          onChange={(value) => (value === DATES ? setChoosing(true) : onChange((value || null) as NamedDays | null))}
        />
      )}
    </div>
  );
}
