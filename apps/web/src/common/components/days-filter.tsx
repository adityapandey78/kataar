'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DateRangePicker } from '@/common/components/date-picker';
import { Select } from '@/common/components/select';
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
export function DaysFilter({ label, icon, options, value, onChange, ...limits }: Props) {
  const place = useRef<HTMLDivElement>(null);
  const usual = options[0]?.value ?? '';
  const [choosing, setChoosing] = useState(false);
  const range = typeof value === 'string' ? null : value;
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
        <DateRangePicker look="pill" icon={icon} label="Dates" placeholder="Choose dates" {...limits} value={range} onChange={(days) => onChange(days ?? usual)} />
      ) : (
        <Select
          look="pill"
          icon={icon}
          label={label}
          value={typeof value === 'string' ? value : usual}
          options={[...options, { value: DATES, label: 'Choose dates' }]}
          onChange={(chosen) => (chosen === DATES ? setChoosing(true) : onChange(chosen))}
        />
      )}
    </div>
  );
}
