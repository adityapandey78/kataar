import { useId } from 'react';
import type { HourCycle } from '@kataar/shared';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { TextButton } from '@/common/components/text-button';
import { addDays, addMonths, todayIn } from '@/common/helpers/calendar';
import { SeriesFields } from '@/modules/shows/components/series-fields';
import { TIMES_SHAPE, type TimesShape } from '@/modules/shows/constants/form';
import {
  endTimeOf,
  lastDayPossible,
  type TimesForm,
  USUAL_HOURS,
} from '@/modules/shows/helpers/form-times';
import { withFirstDay } from '@/modules/shows/helpers/series-form';
import type { StepProps } from '@/modules/shows/types';

const MONTHS_AHEAD = 24;

const SHAPES: { shape: TimesShape; name: string; help: string }[] = [
  {
    shape: TIMES_SHAPE.ONE_DATE,
    name: 'One date',
    help: 'It happens once: a concert, a play, a match.',
  },
  {
    shape: TIMES_SHAPE.SEVERAL_DAYS,
    name: 'Several days, one ticket',
    help: 'A festival weekend, an exhibition that runs for weeks, a course on four Sundays.',
  },
  {
    shape: TIMES_SHAPE.SERIES,
    name: 'Several dates, a ticket for each',
    help: 'People pick their date: a trek every Saturday, a play with eight shows, ten garba nights.',
  },
];

const PAIR = 'grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]';

interface Props extends StepProps {
  form: TimesForm;
  hourCycle: HourCycle;
  /** It is part of a series already: one of its dates, or the pass for all of them. Or it is on sale, and is only moved. */
  inSeries: boolean;
}

/** When it starts and ends, and when people may come in. */
export const WhenFields = ({ form, errors, change, leaveField, hourCycle, inSeries }: Props) => {
  const id = useId();
  const today = todayIn();
  const { shape } = form;
  const shapes = inSeries ? SHAPES.filter((one) => one.shape !== TIMES_SHAPE.SERIES) : SHAPES;
  /** A time is chosen in one go, so what is wrong with it can be said at once. */
  const timeOf = (field: 'time' | 'endTime' | 'doorsTime') => ({
    hourCycle,
    error: errors[field],
    onChange: (time: string) => {
      change({ [field]: time });
      leaveField(field);
    },
  });
  const guessed =
    shape !== TIMES_SHAPE.SEVERAL_DAYS && form.time && form.endTime === null
      ? `We filled in ${USUAL_HOURS} hours. Change it if that is wrong: buyers plan their way home by it.`
      : undefined;
  const others =
    shape === TIMES_SHAPE.SERIES && form.moreTimes.length > 0
      ? 'Of the first start time. The others last as long.'
      : undefined;
  const ends = (
    <TimePicker
      label="Ends at"
      value={endTimeOf(form)}
      hint={[others, guessed].filter(Boolean).join(' ') || undefined}
      {...timeOf('endTime')}
    />
  );
  const doors = (
    <div>
      <TimePicker
        label="Doors open"
        value={form.doorsTime}
        hint="Optional. When people may come in."
        {...timeOf('doorsTime')}
      />
      {form.doorsTime !== null && (
        <TextButton aria-label="Clear when doors open" onClick={() => change({ doorsTime: null })}>
          Clear
        </TextButton>
      )}
    </div>
  );
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-[1.125rem] font-bold">When?</legend>
      <div className={`grid gap-2 ${inSeries ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {shapes.map(({ shape: one, name, help }) => (
          <label key={name} className="option-card items-start">
            <input
              type="radio"
              name={`${id}-shape`}
              aria-describedby={`${id}-${one}`}
              checked={shape === one}
              onChange={() =>
                change(
                  one === TIMES_SHAPE.SERIES && form.date
                    ? { shape: one, ...withFirstDay(form, form.date) }
                    : { shape: one },
                )
              }
            />
            <span className="min-w-0">
              <span className="block font-semibold">{name}</span>
              <span
                id={`${id}-${one}`}
                className="mt-1 block text-[0.9375rem] leading-snug text-mute"
              >
                {help}
              </span>
              <Picture shape={one} />
            </span>
          </label>
        ))}
      </div>
      <div className="mt-6 grid gap-6">
        {shape === TIMES_SHAPE.SERIES ? (
          <SeriesFields
            form={form}
            errors={errors}
            change={change}
            leaveField={leaveField}
            hourCycle={hourCycle}
          />
        ) : (
          <div>
            <div className={PAIR}>
              <DatePicker
                label={shape === TIMES_SHAPE.SEVERAL_DAYS ? 'First day' : 'Date'}
                value={form.date}
                min={today}
                max={addMonths(today, MONTHS_AHEAD)}
                error={errors.date}
                onChange={(date) => change({ date })}
              />
              <TimePicker label="Start time" value={form.time} {...timeOf('time')} />
            </div>
            <p className="mt-1.5 text-[0.9375rem] text-mute">In the venue&apos;s local time.</p>
          </div>
        )}
        {shape === TIMES_SHAPE.SEVERAL_DAYS ? (
          <>
            <div className={PAIR}>
              <DatePicker
                label="Last day"
                value={form.lastDay}
                min={addDays(form.date ?? today, 1)}
                max={lastDayPossible(form.date ?? today)}
                hint="It stays on Explore until this day is over."
                error={errors.lastDay}
                onChange={(lastDay) => {
                  change({ lastDay });
                  leaveField('lastDay');
                }}
              />
              {ends}
            </div>
            <div className={PAIR}>{doors}</div>
          </>
        ) : (
          <div className="grid items-start gap-5 sm:grid-cols-2">
            {ends}
            {doors}
          </div>
        )}
      </div>
    </fieldset>
  );
};

/** One tall, a block of tall ones, or every fourth tall. */
const isTall = (shape: TimesShape, at: number) => {
  switch (shape) {
    case TIMES_SHAPE.ONE_DATE:
      return at === 8;
    case TIMES_SHAPE.SEVERAL_DAYS:
      return at > 5 && at < 11;
    case TIMES_SHAPE.SERIES:
      return at % 4 === 0;
  }
};

/** The days around it as strokes: those it takes place on are tall. */
const Picture = ({ shape }: { shape: TimesShape }) => (
  <svg aria-hidden viewBox="0 0 102 22" className="mt-3 h-5.5 w-25.5" fill="currentColor">
    {Array.from({ length: 17 }, (_, at) => (
      <rect
        key={at}
        x={at * 6}
        y={isTall(shape, at) ? 0 : 12}
        width="3"
        height={isTall(shape, at) ? 22 : 10}
        opacity={isTall(shape, at) ? 1 : 0.3}
      />
    ))}
  </svg>
);
