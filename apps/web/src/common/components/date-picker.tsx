'use client';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { closeDrop, Drop, type DropLabels, useDrop } from '@/common/components/drop';
import { TextButton } from '@/common/components/text-button';
import { addMonths, clampDay, dayAfterKey, dayInWords, type DayRange, isWithin, type Limits, monthInWords, rangeInWords, todayIn, weeksOf } from '@/common/helpers/calendar';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface PickerProps extends DropLabels, Limits {
  placeholder?: string;
}

/** One day, as 'YYYY-MM-DD'. */
export function DatePicker({ value, min, max, onChange, ...rest }: PickerProps & { value: string | null; onChange(day: string): void }) {
  return (
    <CalendarDrop {...rest} shown={value && dayInWords(value)}>
      <Calendar
        min={min}
        max={max}
        range={value ? { from: value, to: value } : null}
        onPick={(day, button) => {
          closeDrop(button);
          onChange(day);
        }}
      />
    </CalendarDrop>
  );
}

/** A first and a last day. The second press completes it; one day alone counts as both. */
export function DateRangePicker({ value, min, max, onChange, ...rest }: PickerProps & { value: DayRange | null; onChange(range: DayRange | null): void }) {
  const [from, setFrom] = useState<string | null>(null);
  const pick = (day: string) => {
    if (from === null) return setFrom(day);
    setFrom(null);
    onChange(day < from ? { from: day, to: from } : { from, to: day });
  };
  return (
    <CalendarDrop {...rest} set={value !== null} shown={value && rangeInWords(value)} onOpen={() => setFrom(null)}>
      <Calendar min={min} max={max} range={from ? { from, to: from } : value} open={from !== null} onPick={pick} />
      <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
        <TextButton
          disabled={!from && !value}
          onClick={() => {
            setFrom(null);
            onChange(null);
          }}
        >
          Clear
        </TextButton>
        <output className="text-mute">{from && 'Now the last day'}</output>
        <TextButton
          onClick={(event) => {
            closeDrop(event.currentTarget);
            if (from) onChange({ from, to: from });
          }}
        >
          Done
        </TextButton>
      </div>
    </CalendarDrop>
  );
}

interface CalendarDropProps extends PickerProps {
  shown: string | null;
  set?: boolean;
  onOpen?(): void;
  children: ReactNode;
}

function CalendarDrop({ children, onOpen, placeholder = 'Choose a date', ...rest }: CalendarDropProps) {
  const id = useId();
  const drop = useDrop();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  return (
    <Drop
      {...rest}
      {...drop}
      onBeforeToggle={(event) => {
        if (event.newState === 'open') onOpen?.();
        drop.onBeforeToggle(event);
      }}
      onShown={() => popup.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus({ preventScroll: true })}
      id={id}
      placeholder={placeholder}
      popup={popup}
      button={{ ref: button, 'aria-haspopup': 'dialog', 'aria-labelledby': `${id}-label ${id}-shown` }}
      panel={{ role: 'dialog', 'aria-labelledby': `${id}-label`, className: 'calendar' }}
    >
      {children}
    </Drop>
  );
}

interface CalendarProps extends Limits {
  range: DayRange | null;
  /** The range has its first day only. */
  open?: boolean;
  onPick(day: string, button: HTMLElement): void;
}

function Calendar({ min, max, range, open = false, onPick }: CalendarProps) {
  const today = todayIn();
  const [cursor, setCursor] = useState(() => clampDay(range?.from ?? today, { min, max }));
  const [hovered, setHovered] = useState<string | null>(null);
  const days = useRef<HTMLTableElement>(null);
  // Pressing the arrows above the days must leave the keyboard on them
  const byKey = useRef(true);
  useEffect(() => {
    if (byKey.current) days.current?.querySelector<HTMLElement>(`[data-day='${cursor}']`)?.focus({ preventScroll: true });
  }, [cursor]);

  const turn = (months: number) => {
    byKey.current = false;
    setCursor(clampDay(addMonths(cursor, months), { min, max }));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const next = dayAfterKey(event.key, event.shiftKey, cursor);
    if (!next) return;
    event.preventDefault();
    byKey.current = true;
    setHovered(null);
    setCursor(clampDay(next, { min, max }));
  };
  const month = cursor.slice(0, 7);
  // While the last day is still open, the days up to the one pointed at are filled in advance
  const end = open ? (hovered ?? cursor) : range?.to;
  const [from, to] = range && end ? [range.from, end].toSorted() : [];
  const place = (date: string) => {
    if (date === from || date === to) return from === to ? 'only' : 'end';
    return from && to && date > from && date < to ? 'between' : undefined;
  };

  return (
    <>
      <div className="flex items-center justify-between">
        <button type="button" className="calendar-turn" aria-label="Previous month" disabled={Boolean(min && month <= min.slice(0, 7))} onClick={() => turn(-1)}>
          <Arrow className="rotate-180" />
        </button>
        <h2 aria-live="polite" className="text-lg font-bold">
          {monthInWords(cursor)}
        </h2>
        <button type="button" className="calendar-turn" aria-label="Next month" disabled={Boolean(max && month >= max.slice(0, 7))} onClick={() => turn(1)}>
          <Arrow />
        </button>
      </div>
      {/* A calendar's days are the ARIA pattern for a table one moves through by key */}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role */}
      <table ref={days} role="grid" aria-label={monthInWords(cursor)} className="calendar-days" onKeyDown={onKeyDown} onPointerLeave={() => setHovered(null)}>
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" abbr={name}>
                {name.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(cursor).map((week, i) => (
            <tr key={i}>
              {week.map((date, column) =>
                date ? (
                  <td key={date} aria-selected={date === range?.from || date === range?.to} data-place={place(date)} data-from={date === from || undefined}>
                    <button
                      type="button"
                      data-day={date}
                      tabIndex={date === cursor ? 0 : -1}
                      disabled={!isWithin(date, { min, max })}
                      aria-label={dayInWords(date)}
                      aria-current={date === today ? 'date' : undefined}
                      onPointerEnter={() => setHovered(date)}
                      onClick={(event) => {
                        byKey.current = true;
                        setCursor(date);
                        onPick(date, event.currentTarget);
                      }}
                    >
                      {Number(date.slice(8))}
                    </button>
                  </td>
                ) : (
                  <td key={column} aria-hidden />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const Arrow = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 20 20" className={`size-5 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="m7.5 4 6 6-6 6" />
  </svg>
);
