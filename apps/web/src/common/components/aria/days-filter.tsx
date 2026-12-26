'use client';
import { useEffect, useRef, useState } from 'react';
import { DateRangePicker } from '@/common/components/aria/date-picker';
import { Select } from '@/common/components/aria/select';
import { DROP_LOOK } from '@/common/constants/looks';
import type { DaysFilterProps } from '@/common/types/components';

const CHOOSE_DATES = 'dates';

export const DaysFilter = ({
  label,
  icon,
  options,
  value,
  onChange,
  ...limits
}: DaysFilterProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const defaultValue = options[0]?.value ?? '';
  const [isOpen, setIsOpen] = useState(false);
  const range = typeof value === 'string' ? null : value;
  const showsCalendar = isOpen || range !== null;
  const showedCalendarRef = useRef(showsCalendar);

  useEffect(() => {
    // The button that had the keyboard has just been replaced by this one
    if (showedCalendarRef.current && !showsCalendar) {
      containerRef.current?.querySelector('button')?.focus();
    }
    showedCalendarRef.current = showsCalendar;
  }, [showsCalendar]);

  return (
    <div ref={containerRef} className="min-w-0">
      {showsCalendar ? (
        <DateRangePicker
          look={DROP_LOOK.PILL}
          icon={icon}
          label="Dates"
          placeholder="Choose dates"
          {...limits}
          value={range}
          open={isOpen}
          onOpen={setIsOpen}
          onChange={(days) => onChange(days ?? defaultValue)}
        />
      ) : (
        <Select
          look={DROP_LOOK.PILL}
          icon={icon}
          label={label}
          value={typeof value === 'string' ? value : defaultValue}
          options={[...options, { value: CHOOSE_DATES, label: 'Choose dates' }]}
          onChange={(chosen) => (chosen === CHOOSE_DATES ? setIsOpen(true) : onChange(chosen))}
        />
      )}
    </div>
  );
};
