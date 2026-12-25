import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { HourCycle } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { Cross, Plus } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { addDays, addMonths, todayIn } from '@/common/helpers/calendar';
import { formatDay, plural } from '@/common/helpers/format';
import type { Errors } from '@/modules/shows/helpers/event-form';
import { dateTakenOut } from '@/modules/shows/helpers/says';
import {
  clockWords,
  type DatesForm,
  datesInWords,
  datesOf,
  dayOf,
  hasTimes,
  putIn,
  slotOf,
  takeOut,
  timeOf,
  WEEKDAYS,
  withFirstDay,
  withoutTime,
  withTime,
} from '@/modules/shows/helpers/series-form';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';

const MONTHS_AHEAD = 24;
const YEAR = 365;
/** So many stand there at first: enough for a season of Saturdays, and on a phone no wall. */
const DATES_AT_FIRST = 14;

interface Props {
  form: DatesForm;
  errors: Errors;
  /** From what the form is by then: Undo comes after more has been typed. */
  change(part: (now: DatesForm) => Partial<DatesForm>): void;
  leaveField(field: string): void;
  hourCycle: HourCycle;
}

/** On which days a series takes place, and at which times. */
export const SeriesFields = ({ form, errors, change, leaveField, hourCycle }: Props) => {
  const id = useId();
  const today = todayIn();
  const from = form.date ?? today;
  const setTime = (nth: number) => (time: string) => {
    change((now) => withTime(now, nth, time));
    leaveField(nth === 0 ? 'time' : `time:${nth}`);
  };
  return (
    <div className="grid gap-6">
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
                aria-describedby={errors.weekdays ? `${id}-weekdays` : undefined}
                checked={form.weekdays.includes(day)}
                onChange={({ target }) => {
                  change(({ weekdays }) => ({
                    weekdays: target.checked
                      ? [...weekdays, day]
                      : weekdays.filter((one) => one !== day),
                  }));
                  leaveField('dates');
                }}
              />
              {name.slice(0, 3)}
            </label>
          ))}
        </div>
        {errors.weekdays && (
          <p id={`${id}-weekdays`} className="mt-2 font-medium text-alert">
            {errors.weekdays}
          </p>
        )}
      </fieldset>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DatePicker
          label="First date"
          value={form.date}
          min={today}
          max={addMonths(today, MONTHS_AHEAD)}
          error={errors.date}
          onChange={(date) => change((now) => withFirstDay(now, date))}
        />
        {form.weekdays.length > 0 && (
          <DatePicker
            label="Last date"
            value={form.until}
            min={from}
            max={addDays(from, YEAR)}
            error={errors.until}
            onChange={(until) => {
              change(() => ({ until }));
              leaveField('until');
              leaveField('dates');
            }}
          />
        )}
      </div>
      <div>
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <TimePicker
            label="Start time"
            value={form.time}
            hourCycle={hourCycle}
            error={errors.time}
            onChange={setTime(0)}
          />
          {form.moreTimes.map((time, at) => {
            const nth = at + 1;
            const label = `Start time ${nth + 1}`;
            return (
              // They have no name of their own, and only the last ones come and go
              // oxlint-disable-next-line react/no-array-index-key
              <div key={nth}>
                <TimePicker
                  label={label}
                  value={time}
                  hourCycle={hourCycle}
                  error={errors[`time:${nth}`]}
                  onChange={setTime(nth)}
                />
                <TextButton
                  aria-label={`Take out ${label.toLowerCase()}`}
                  onClick={() => change((now) => withoutTime(now, nth))}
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
      <Dates form={form} error={errors.dates} change={change} hourCycle={hourCycle} />
    </div>
  );
};

/** What comes of it, date by date. Each can be taken out, and others can be added. */
const Dates = ({
  form,
  error,
  change,
  hourCycle,
}: Pick<Props, 'form' | 'change' | 'hourCycle'> & { error?: string }) => {
  const [showsAll, setShowsAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const offerUndo = useUndoOffer();
  const sentence = datesInWords(form);
  if (sentence === null) {
    return null;
  }

  const dates = datesOf(form);
  const several = hasTimes(form);
  const nameOf = (slot: string) =>
    `${formatDay(`${dayOf(slot)}T00:00:00Z`, 'UTC')}${several ? `, ${clockWords(timeOf(slot))}` : ''}`;
  const shown = showsAll ? dates : dates.slice(0, DATES_AT_FIRST);
  const remove = (slot: string, at: number) => {
    flushSync(() => change((now) => takeOut(now, slot)));
    // What had the keyboard is gone, and the next one has come to its place
    const buttons = list.current?.querySelectorAll('button');
    buttons?.[Math.min(at, buttons.length - 1)]?.focus();
    offerUndo(dateTakenOut(nameOf(slot), () => change((now) => putIn(now, slot))));
  };
  return (
    <section aria-label="The dates" className="rounded-[0.625rem] bg-lifted/50 p-4 sm:p-5">
      <output className="figures block text-lg leading-snug font-bold">{sentence}</output>
      {error && (
        <p data-wrong tabIndex={-1} className="mt-2 font-medium text-alert outline-none">
          {error}
        </p>
      )}
      <p className="mt-1 text-[0.9375rem] text-mute">
        You type everything once. Each date has its own places and its own sales.
      </p>
      <ul ref={list} className="mt-4 flex flex-wrap gap-2">
        {shown.map((slot, at) => (
          <li key={slot}>
            <button
              type="button"
              className="chip figures !px-3.5"
              aria-label={`Take out ${nameOf(slot)}`}
              onClick={() => remove(slot, at)}
            >
              {nameOf(slot)}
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
        <OneMore form={form} change={change} hourCycle={hourCycle} />
      </div>
    </section>
  );
};

/** A date beside the pattern: a holiday, an extra show. */
const OneMore = ({ form, change, hourCycle }: Pick<Props, 'form' | 'change' | 'hourCycle'>) => {
  const [adding, setAdding] = useState<{ day: string | null; time: string | null } | null>(null);
  const box = useRef<HTMLFieldSetElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const today = todayIn();
  const close = () => {
    flushSync(() => setAdding(null));
    opener.current?.focus();
  };
  if (adding === null) {
    return (
      <TextButton
        ref={opener}
        onClick={() => {
          flushSync(() => setAdding({ day: null, time: form.time }));
          box.current?.querySelector('button')?.focus();
        }}
      >
        <Plus />
        Add one more date
      </TextButton>
    );
  }
  const { day, time } = adding;
  const slot = day && time && slotOf(day, time);
  const isThere = slot !== null && slot !== '' && datesOf(form).includes(slot);
  return (
    <fieldset
      ref={box}
      aria-label="One more date"
      className="mt-3 w-full min-w-0 border-t border-line pt-4"
    >
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DatePicker
          label="Date"
          value={day}
          min={today}
          max={addMonths(today, MONTHS_AHEAD)}
          error={isThere ? 'That date is there already.' : undefined}
          onChange={(next) => setAdding({ day: next, time })}
        />
        <TimePicker
          label="Start"
          value={time}
          hourCycle={hourCycle}
          onChange={(next) => setAdding({ day, time: next })}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-6">
        <Button
          size={BUTTON_SIZE.SMALL}
          disabled={!slot || isThere}
          onClick={() => {
            if (slot) {
              change((now) => putIn(now, slot));
            }
            close();
          }}
        >
          Add this date
        </Button>
        <TextButton onClick={close}>Cancel</TextButton>
      </div>
    </fieldset>
  );
};
