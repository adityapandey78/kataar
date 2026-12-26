'use client';
import { DateRangePicker, Select } from '@/common/components/controls';
import { SearchField } from '@/common/components/field';
import { Tabs } from '@/common/components/tabs';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { todayIn } from '@/common/helpers/calendar';
import { toEventOptions } from '@/common/helpers/event-options';
import { ordersPath, STATUS_OPTIONS } from '@/modules/orders/helpers/order-filters';
import { useOrderSearch } from '@/modules/orders/hooks/use-order-search';
import type { OrderFilterBarProps } from '@/modules/orders/types/components';

export const OrderFilterBar = ({ filters, shows, timeZone, onChange }: OrderFilterBarProps) => {
  const { q, eventId, days, status } = filters;
  const { inputRef, searchAfterPause, searchNow, clearSearch } = useOrderSearch(q, (search) =>
    onChange({ q: search }),
  );
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_18rem_15rem]">
        <div className="sm:col-span-2 lg:col-span-1">
          <SearchField
            ref={inputRef}
            label="Email or order number"
            defaultValue={q ?? ''}
            maxLength={254}
            onChange={(event) => searchAfterPause(event.target.value)}
            onKeyDown={(event) =>
              event.key === KEYBOARD_KEY.ENTER && searchNow(event.currentTarget.value)
            }
            onClear={clearSearch}
          />
        </div>
        <Select
          label="Event"
          searchable
          value={eventId ?? ''}
          options={toEventOptions(shows)}
          placeholder="One event"
          onChange={(chosenId) => onChange({ eventId: chosenId || null })}
        />
        <DateRangePicker
          label="Dates"
          placeholder="Any day"
          max={todayIn(timeZone)}
          value={days}
          onChange={(chosenDays) => onChange({ days: chosenDays })}
        />
      </div>
      <Tabs
        label="Status"
        tabs={STATUS_OPTIONS.map(({ value, name }) => ({
          name,
          href: ordersPath({ ...filters, status: value }),
          current: status === value,
        }))}
      />
    </div>
  );
};
