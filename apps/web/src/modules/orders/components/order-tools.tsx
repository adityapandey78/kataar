'use client';
import { useEffect, useRef } from 'react';
import { Select } from '@/common/components/controls';
import { SearchField } from '@/common/components/field';
import { Tabs } from '@/common/components/tabs';
import { formatDay } from '@/common/helpers/format';
import type { Show } from '@/common/services/sales';
import { type Filters, ordersPath, searchOf, STATUS_FILTERS } from '@/modules/orders/helpers/order-filters';

/** A pause in typing this long means the question is asked. */
const PAUSE_MS = 350;

interface Props {
  filters: Filters;
  shows: Pick<Show, 'id' | 'name' | 'startsAt' | 'venue'>[];
  onChange(change: Partial<Filters>): void;
}

export function OrderTools({ filters, shows, onChange }: Props) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const box = useRef<HTMLInputElement>(null);
  const searched = useRef(filters.q);
  const search = (typed: string, wait = PAUSE_MS) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      searched.current = searchOf(typed);
      onChange({ q: searched.current });
    }, wait);
  };
  // A search that changed without typing: the Back button, a link, or Clear
  useEffect(() => {
    if (filters.q === searched.current || !box.current) return;
    clearTimeout(timer.current);
    searched.current = filters.q;
    box.current.value = filters.q ?? '';
  }, [filters.q]);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
        <SearchField
          ref={box}
          label="Email or order number"
          defaultValue={filters.q ?? ''}
          maxLength={254}
          onChange={(event) => search(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && search(event.currentTarget.value, 0)}
          onClear={() => {
            if (box.current) box.current.value = '';
            search('', 0);
          }}
        />
        <Select
          label="Event"
          searchable
          value={filters.eventId ?? ''}
          options={[{ value: '', label: 'Every event' }, ...shows.map(({ id, name, startsAt, venue }) => ({ value: id, label: name, note: formatDay(startsAt, venue.timezone) }))]}
          placeholder="One event"
          onChange={(eventId) => onChange({ eventId: eventId || null })}
        />
      </div>
      <Tabs label="Status" tabs={STATUS_FILTERS.map(({ value, name }) => ({ name, href: ordersPath({ ...filters, status: value }), current: filters.status === value }))} />
    </div>
  );
}
