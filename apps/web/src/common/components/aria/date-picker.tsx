'use client';
import { type CalendarDate, parseDate } from '@internationalized/date';
import { type ReactNode, useContext, useId, useRef } from 'react';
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
  type DropLabels,
  DropNote,
  DropPopup,
  labelClass,
  Ours,
} from '@/common/components/aria/drop';
import { Next } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import {
  clampDay,
  dayInWords,
  type DayRange,
  type Limits,
  rangeInWords,
  todayIn,
} from '@/common/helpers/calendar';

interface PickerProps extends DropLabels, Limits {
  placeholder?: string;
}

const dated = (day: string | undefined) => (day ? parseDate(day) : undefined);

/** What both calendars share. They open at the day that is chosen, or at today, which is where the events are, whatever the device says. */
const usual = ({ min, max }: Limits, chosen = todayIn()) =>
  ({
    firstDayOfWeek: 'mon',
    minValue: dated(min),
    maxValue: dated(max),
    defaultFocusedValue: parseDate(clampDay(chosen, { min, max })),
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
    <CalendarDrop {...rest} shown={value && dayInWords(value)}>
      {(close) => (
        <Calendar
          {...usual({ min, max }, value ?? undefined)}
          value={value ? parseDate(value) : null}
          onChange={(day) => {
            close();
            onChange(day.toString());
          }}
        >
          <Month />
        </Calendar>
      )}
    </CalendarDrop>
  );
};

interface RangeProps extends PickerProps {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  /** Left out: it opens and closes by itself. */
  open?: boolean;
  onOpen?(open: boolean): void;
}

/** A first and a last day, in any order. One day alone counts as both. */
export const DateRangePicker = ({ value, min, max, onChange, ...rest }: RangeProps) => {
  return (
    <CalendarDrop {...rest} set={value !== null} shown={value && rangeInWords(value)}>
      {(close) => (
        <DaysCalendar min={min} max={max} value={value} onChange={onChange} onDone={close} />
      )}
    </CalendarDrop>
  );
};

interface DaysProps extends Limits {
  value: DayRange | null;
  onChange(range: DayRange | null): void;
  onDone(): void;
}

/** Its calendar, for whoever opens one in a place of their own. */
export const DaysCalendar = ({ value, min, max, onChange, onDone }: DaysProps) => (
  // A first day alone is forgotten when somebody presses elsewhere, and not taken for a choice
  <RangeCalendar
    {...usual({ min, max }, value?.from)}
    className="is-range"
    commitBehavior="reset"
    value={value && { start: parseDate(value.from), end: parseDate(value.to) }}
    onChange={({ start, end }) => onChange({ from: start.toString(), to: end.toString() })}
  >
    <Month />
    <RangeAnswers chosen={value !== null} onChange={onChange} onDone={onDone} />
  </RangeCalendar>
);

const RangeAnswers = ({
  chosen,
  onChange,
  onDone,
}: {
  chosen: boolean;
  onChange(range: DayRange | null): void;
  onDone(): void;
}) => {
  const state = useContext(RangeCalendarStateContext)!;
  const first = state.anchorDate?.toString();
  return (
    <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
      <TextButton
        disabled={!first && !chosen}
        onClick={() => {
          state.setAnchorDate(null);
          onChange(null);
          // This button is dead now and would take the keyboard with it
          state.setFocused(true);
        }}
      >
        Clear
      </TextButton>
      <output className="text-mute">{first && 'Now the last day'}</output>
      <TextButton
        onClick={() => {
          onDone();
          if (first) {
            onChange({ from: first, to: first });
          }
        }}
      >
        Done
      </TextButton>
    </div>
  );
};

interface CalendarDropProps extends PickerProps {
  shown: string | null;
  set?: boolean;
  open?: boolean;
  onOpen?(open: boolean): void;
  children(close: () => void): ReactNode;
}

const CalendarDrop = ({
  children,
  open,
  onOpen,
  label,
  hideLabel,
  disabled,
  placeholder = 'Choose a date',
  ...rest
}: CalendarDropProps) => {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Ours>
      <div className="min-w-0">
        <span id={`${id}-label`} className={labelClass({ hideLabel, look: rest.look })}>
          {label}
        </span>
        <DialogTrigger isOpen={open} onOpenChange={onOpen}>
          <DropButton
            {...rest}
            id={id}
            button={button}
            placeholder={placeholder}
            isDisabled={disabled}
            aria-labelledby={`${id}-label ${id}-shown`}
          />
          <DropPopup button={button} title={label} className="calendar">
            <Dialog aria-label={label}>{({ close }) => children(close)}</Dialog>
          </DropPopup>
        </DialogTrigger>
        <DropNote id={id} {...rest} />
      </div>
    </Ours>
  );
};

const Month = () => {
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
