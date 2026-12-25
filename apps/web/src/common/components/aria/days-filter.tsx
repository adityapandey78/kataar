'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DateRangePicker } from '@/common/components/aria/date-picker';
import { Select } from '@/common/components/aria/select';
import { DROP_LOOK } from '@/common/constants/looks';
import type { DayRange, Limits } from '@/common/helpers/calendar';
import type { Option } from '@/common/helpers/listbox';

const DATES = 'dates';

interface Props extends Limits {
  label: string;
  icon?: ReactNode;
  /** The usual days. The first is what an empty calendar goes back to. */
  options: Option[];
  value: string | DayRange;
  onChange(value: string | DayRange): void;
}

/** A list of the usual days. "Choose dates" turns it into a calendar, and a calendar without dates turns back. */
export const DaysFilter = ({ label, icon, options, value, onChange, ...limits }: Props) => {
  const place = useRef<HTMLDivElement>(null);
  const usual = options[0]?.value ?? '';
  const [open, setOpen] = useState(false);
  const range = typeof value === 'string' ? null : value;
  const calendar = open || range !== null;
  const wasCalendar = useRef(calendar);

  useEffect(() => {
    // The button that had the keyboard has just been replaced by this one
    if (wasCalendar.current && !calendar) {
      place.current?.querySelector('button')?.focus();
    }
    wasCalendar.current = calendar;
  }, [calendar]);

  return (
    <div ref={place} className="min-w-0">
      {calendar ? (
        <DateRangePicker
          look={DROP_LOOK.PILL}
          icon={icon}
          label="Dates"
          placeholder="Choose dates"
          {...limits}
          value={range}
          open={open}
          onOpen={setOpen}
          onChange={(days) => onChange(days ?? usual)}
        />
      ) : (
        <Select
          look={DROP_LOOK.PILL}
          icon={icon}
          label={label}
          value={typeof value === 'string' ? value : usual}
          options={[...options, { value: DATES, label: 'Choose dates' }]}
          onChange={(chosen) => (chosen === DATES ? setOpen(true) : onChange(chosen))}
        />
      )}
    </div>
  );
};
