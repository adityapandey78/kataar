import { type Ref, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/common/components/button';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { Cross, Plus } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { addDays, addMonths, todayIn } from '@/common/helpers/calendar';
import { plural, formatCalendarDay } from '@/common/helpers/format';
import { datesText, formatClockTime, WEEKDAYS } from '@/modules/shows/helpers/dates-text';
import { dateRemoved } from '@/modules/shows/helpers/form-undo-messages';
import {
  addDate,
  changeFirstDay,
  changeStartTime,
  getSeriesDates,
  getSlotDay,
  getSlotTime,
  hasSeveralTimes,
  removeDate,
  removeStartTime,
  toSlot,
} from '@/modules/shows/helpers/series-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';
import type { SeriesFieldsProps } from '@/modules/shows/types/components';
import type { Slot } from '@/modules/shows/types/helpers';

const MONTHS_AHEAD = 24;
const MAX_DAYS_LONG = 365;
/** So many stand there at first: enough for a season of Saturdays, and on a phone no wall. */
const DATES_AT_FIRST = 14;

export const SeriesFields = (props: SeriesFieldsProps) => {
  const { form, errors, change, leaveField, hourCycle } = props;
  const today = todayIn();
  const firstDay = form.date ?? today;
  return (
    <div className="grid gap-6">
      <WeekdayFields {...props} />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DatePicker
          label="First date"
          value={form.date}
          min={today}
          max={addMonths(today, MONTHS_AHEAD)}
          error={errors.date}
          onChange={(date) => change((current) => changeFirstDay(current, date))}
        />
        {form.weekdays.length > 0 && (
          <DatePicker
            label="Last date"
            value={form.until}
            min={firstDay}
            max={addDays(firstDay, MAX_DAYS_LONG)}
            error={errors.until}
            onChange={(until) => {
              change(() => ({ until }));
              leaveField('until');
              leaveField('dates');
            }}
          />
        )}
      </div>
      <StartTimeFields {...props} />
      <ChosenDates form={form} error={errors.dates} change={change} hourCycle={hourCycle} />
    </div>
  );
};

const WeekdayFields = ({ form, errors, change, leaveField }: SeriesFieldsProps) => {
  const errorId = `${useId()}-weekdays`;
  const chooseDay = (day: number, isChosen: boolean) => {
    change(({ weekdays }) => ({
      weekdays: isChosen ? [...weekdays, day] : weekdays.filter((chosenDay) => chosenDay !== day),
    }));
    leaveField('dates');
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-semibold">On which days?</legend>
      <div className="grid grid-cols-7 gap-1 sm:max-w-md sm:gap-2">
        {WEEKDAYS.map((name, day) => (
          <label key={name} className="chip justify-center !px-0 text-[0.9375rem]">
            <input
              type="checkbox"
              className="sr-only"
              aria-label={name}
              aria-invalid={day === 0 && errors.weekdays ? true : undefined}
              aria-describedby={errors.weekdays ? errorId : undefined}
              checked={form.weekdays.includes(day)}
              onChange={({ target }) => chooseDay(day, target.checked)}
            />
            {name.slice(0, 3)}
          </label>
        ))}
      </div>
      {errors.weekdays && (
        <p id={errorId} className="mt-2 font-medium text-alert">
          {errors.weekdays}
        </p>
      )}
    </fieldset>
  );
};

const StartTimeFields = ({ form, errors, change, leaveField, hourCycle }: SeriesFieldsProps) => {
  /** `position`: 0 for the first time of a day. */
  const changeTime = (position: number, time: string) => {
    change((current) => changeStartTime(current, position, time));
    leaveField(position === 0 ? 'time' : `time:${position}`);
  };
  return (
    <div>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <TimePicker
          label="Start time"
          value={form.time}
          hourCycle={hourCycle}
          error={errors.time}
          onChange={(time) => changeTime(0, time)}
        />
        {form.moreTimes.map((time, index) => {
          const position = index + 1;
          const label = `Start time ${position + 1}`;
          return (
            // They have no name of their own, and only the last ones come and go
            // oxlint-disable-next-line react/no-array-index-key
            <div key={position}>
              <TimePicker
                label={label}
                value={time}
                hourCycle={hourCycle}
                error={errors[`time:${position}`]}
                onChange={(chosenTime) => changeTime(position, chosenTime)}
              />
              <TextButton
                aria-label={`Take out ${label.toLowerCase()}`}
                onClick={() => change((current) => removeStartTime(current, position))}
              >
                Take it out
              </TextButton>
            </div>
          );
        })}
      </div>
      <TextButton
        className="mt-2"
        disabled={form.time === null || form.moreTimes.includes(null)}
        onClick={() => change(({ moreTimes }) => ({ moreTimes: [...moreTimes, null] }))}
      >
        <Plus />
        Add another time
      </TextButton>
      <p className="text-[0.9375rem] text-mute">In the venue&apos;s local time.</p>
    </div>
  );
};

const ChosenDates = ({
  form,
  error,
  change,
  hourCycle,
}: Pick<SeriesFieldsProps, 'form' | 'change' | 'hourCycle'> & { error?: string }) => {
  const [showsAll, setShowsAll] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const offerUndo = useUndoOffer();
  const summary = datesText(form);
  if (summary === null) {
    return null;
  }

  const dates = getSeriesDates(form);
  const shownDates = showsAll ? dates : dates.slice(0, DATES_AT_FIRST);
  const hasTimes = hasSeveralTimes(form);
  const slotText = (slot: Slot) => {
    const day = formatCalendarDay(getSlotDay(slot));
    return hasTimes ? `${day}, ${formatClockTime(getSlotTime(slot))}` : day;
  };
  const takeOut = (slot: Slot, index: number) => {
    flushSync(() => change((current) => removeDate(current, slot)));
    // What had the keyboard is gone, and the next one has come to its place
    const buttons = listRef.current?.querySelectorAll('button');
    buttons?.[Math.min(index, buttons.length - 1)]?.focus();
    offerUndo(dateRemoved(slotText(slot), () => change((current) => addDate(current, slot))));
  };
  return (
    <section aria-label="The dates" className="rounded-[0.625rem] bg-lifted/50 p-4 sm:p-5">
      <output className="figures block text-lg leading-snug font-bold">{summary}</output>
      {error && (
        <p data-wrong tabIndex={-1} className="mt-2 font-medium text-alert outline-none">
          {error}
        </p>
      )}
      <p className="mt-1 text-[0.9375rem] text-mute">
        You type everything once. Each date has its own places and its own sales.
      </p>
      <ul ref={listRef} className="mt-4 flex flex-wrap gap-2">
        {shownDates.map((slot, index) => (
          <li key={slot}>
            <button
              type="button"
              className="chip figures !px-3.5"
              aria-label={`Take out ${slotText(slot)}`}
              onClick={() => takeOut(slot, index)}
            >
              {slotText(slot)}
              <Cross className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-x-6">
        {dates.length > DATES_AT_FIRST && (
          <TextButton aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Only the first dates' : `All ${plural(dates.length, 'date')}`}
          </TextButton>
        )}
        <ExtraDate form={form} change={change} hourCycle={hourCycle} />
      </div>
    </section>
  );
};

const ExtraDate = (props: Pick<SeriesFieldsProps, 'form' | 'change' | 'hourCycle'>) => {
  const [isAdding, setIsAdding] = useState(false);
  const fieldsRef = useRef<HTMLFieldSetElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const open = () => {
    flushSync(() => setIsAdding(true));
    fieldsRef.current?.querySelector('button')?.focus();
  };
  const close = () => {
    flushSync(() => setIsAdding(false));
    openerRef.current?.focus();
  };
  if (isAdding) {
    return <ExtraDateFields {...props} ref={fieldsRef} onClose={close} />;
  }
  return (
    <TextButton ref={openerRef} onClick={open}>
      <Plus />
      Add one more date
    </TextButton>
  );
};

const ExtraDateFields = ({
  ref,
  form,
  change,
  hourCycle,
  onClose,
}: Pick<SeriesFieldsProps, 'form' | 'change' | 'hourCycle'> & {
  ref: Ref<HTMLFieldSetElement>;
  onClose(): void;
}) => {
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState(form.time);
  const today = todayIn();
  const slot = day && time ? toSlot(day, time) : null;
  const isThereAlready = slot !== null && getSeriesDates(form).includes(slot);
  const add = () => {
    if (slot) {
      change((current) => addDate(current, slot));
    }
    onClose();
  };
  return (
    <fieldset
      ref={ref}
      aria-label="One more date"
      className="mt-3 w-full min-w-0 border-t border-line pt-4"
    >
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DatePicker
          label="Date"
          value={day}
          min={today}
          max={addMonths(today, MONTHS_AHEAD)}
          error={isThereAlready ? 'That date is there already.' : undefined}
          onChange={setDay}
        />
        <TimePicker label="Start" value={time} hourCycle={hourCycle} onChange={setTime} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6">
        <Button size={BUTTON_SIZE.SMALL} disabled={!slot || isThereAlready} onClick={add}>
          Add this date
        </Button>
        <TextButton onClick={onClose}>Cancel</TextButton>
      </div>
    </fieldset>
  );
};
