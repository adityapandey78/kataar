'use client';
import { type CalendarDate, parseDate } from '@internationalized/date';
import { useContext, useId, useRef } from 'react';
import { Button } from 'react-aria-components/Button';
import {
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  CalendarHeading,
} from 'react-aria-components/Calendar';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { RangeCalendar, RangeCalendarStateContext } from 'react-aria-components/RangeCalendar';
import {
  DropButton,
  DropHelpText,
  DropPopup,
  labelClass,
  AriaProviders,
} from '@/common/components/aria/drop';
import { Next } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { clampDay, dayInWords, rangeInWords, todayIn } from '@/common/helpers/calendar';
import type {
  CalendarPickerProps,
  DaysProps,
  PickerProps,
  RangeProps,
} from '@/common/types/components';
import type { DayRange, Limits } from '@/common/types/helpers';

const toCalendarDate = (day: string | undefined) => (day ? parseDate(day) : undefined);

/** Today is the day where the events are, whatever the device says. */
const commonCalendarProps = ({ min, max }: Limits, selectedDay = todayIn()) =>
  ({
    firstDayOfWeek: 'mon',
    minValue: toCalendarDate(min),
    maxValue: toCalendarDate(max),
    defaultFocusedValue: parseDate(clampDay(selectedDay, { min, max })),
    autoFocus: true,
  }) as const;

/** One day, as 'YYYY-MM-DD'. */
export const DatePicker = ({
  value,
  min,
  max,
  onChange,
  ...rest
}: PickerProps & { value: string | null; onChange(day: string): void }) => {
  return (
    <CalendarPicker {...rest} valueText={value && dayInWords(value)}>
      {(close) => (
        <Calendar
          {...commonCalendarProps({ min, max }, value ?? undefined)}
          value={value ? parseDate(value) : null}
          onChange={(day) => {
            close();
            onChange(day.toString());
          }}
        >
          <MonthGrid />
        </Calendar>
      )}
    </CalendarPicker>
  );
};

/** A first and a last day, in any order. One day alone counts as both. */
export const DateRangePicker = ({ value, min, max, onChange, ...rest }: RangeProps) => {
  return (
    <CalendarPicker {...rest} isActive={value !== null} valueText={value && rangeInWords(value)}>
      {(close) => (
        <DaysCalendar min={min} max={max} value={value} onChange={onChange} onDone={close} />
      )}
    </CalendarPicker>
  );
};

export const DaysCalendar = ({ value, min, max, onChange, onDone }: DaysProps) => (
  // A first day alone is forgotten when somebody presses elsewhere, and not taken for a choice
  <RangeCalendar
    {...commonCalendarProps({ min, max }, value?.from)}
    className="is-range"
    commitBehavior="reset"
    value={value && { start: parseDate(value.from), end: parseDate(value.to) }}
    onChange={({ start, end }) => onChange({ from: start.toString(), to: end.toString() })}
  >
    <MonthGrid />
    <RangeButtons hasValue={value !== null} onChange={onChange} onDone={onDone} />
  </RangeCalendar>
);

const RangeButtons = ({
  hasValue,
  onChange,
  onDone,
}: {
  hasValue: boolean;
  onChange(range: DayRange | null): void;
  onDone(): void;
}) => {
  const state = useContext(RangeCalendarStateContext)!;
  const firstDay = state.anchorDate?.toString();
  return (
    <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
      <TextButton
        disabled={!firstDay && !hasValue}
        onClick={() => {
          state.setAnchorDate(null);
          onChange(null);
          // This button is dead now and would take the keyboard with it
          state.setFocused(true);
        }}
      >
        Clear
      </TextButton>
      <output className="text-mute">{firstDay && 'Now the last day'}</output>
      <TextButton
        onClick={() => {
          onDone();
          if (firstDay) {
            onChange({ from: firstDay, to: firstDay });
          }
        }}
      >
        Done
      </TextButton>
    </div>
  );
};

const CalendarPicker = ({
  children,
  open,
  onOpen,
  label,
  hideLabel,
  disabled,
  placeholder = 'Choose a date',
  ...rest
}: CalendarPickerProps) => {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <AriaProviders>
      <div className="min-w-0">
        <span id={`${id}-label`} className={labelClass({ hideLabel, look: rest.look })}>
          {label}
        </span>
        <DialogTrigger isOpen={open} onOpenChange={onOpen}>
          <DropButton
            {...rest}
            id={id}
            buttonRef={buttonRef}
            placeholder={placeholder}
            isDisabled={disabled}
            aria-labelledby={`${id}-label ${id}-shown`}
          />
          <DropPopup buttonRef={buttonRef} title={label} className="calendar">
            <Dialog aria-label={label}>{({ close }) => children(close)}</Dialog>
          </DropPopup>
        </DialogTrigger>
        <DropHelpText id={id} {...rest} />
      </div>
    </AriaProviders>
  );
};

const MonthGrid = () => {
  const today = todayIn();
  return (
    <>
      <div className="flex items-center justify-between">
        <Button slot="previous" aria-label="Previous month" className="calendar-turn" data-name="">
          <Next className="size-5 rotate-180" />
        </Button>
        <CalendarHeading className="text-lg font-bold" />
        <Button slot="next" aria-label="Next month" className="calendar-turn" data-name="">
          <Next />
        </Button>
      </div>
      <CalendarGrid className="calendar-days" weekdayStyle="short">
        <CalendarGridHeader>
          {(day) => <CalendarHeaderCell>{day.slice(0, 2)}</CalendarHeaderCell>}
        </CalendarGridHeader>
        <CalendarGridBody>
          {(date: CalendarDate) => (
            <CalendarCell
              date={date}
              className={`calendar-day ${date.toString() === today ? 'is-today' : ''}`}
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </>
  );
};
