import { useId } from 'react';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { TextButton } from '@/common/components/text-button';
import { addDays, addMonths, todayIn } from '@/common/helpers/calendar';
import { SeriesFields } from '@/modules/shows/components/series-fields';
import { TIMES_SHAPE, type TimesShape } from '@/modules/shows/constants/form';
import {
  getEndTime,
  getLatestLastDay,
  USUAL_EVENT_HOURS,
} from '@/modules/shows/helpers/form-times';
import { changeFirstDay } from '@/modules/shows/helpers/series-form';
import type { WhenFieldsProps } from '@/modules/shows/types/components';

const MONTHS_AHEAD = 24;

const SHAPE_OPTIONS: { shape: TimesShape; name: string; help: string }[] = [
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

const PAIR_CLASS = 'grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]';

export const WhenFields = (props: WhenFieldsProps) => {
  const { form } = props;
  const isSeveralDays = form.shape === TIMES_SHAPE.SEVERAL_DAYS;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-[1.125rem] font-bold">When?</legend>
      <ShapeOptions {...props} />
      <div className="mt-6 grid gap-6">
        <StartFields {...props} />
        {isSeveralDays ? (
          <>
            <div className={PAIR_CLASS}>
              <LastDayField {...props} />
              <EndTimeField {...props} />
            </div>
            <div className={PAIR_CLASS}>
              <DoorsTimeField {...props} />
            </div>
          </>
        ) : (
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <EndTimeField {...props} />
            <DoorsTimeField {...props} />
          </div>
        )}
      </div>
    </fieldset>
  );
};

const ShapeOptions = ({ form, change, inSeries }: WhenFieldsProps) => {
  const id = useId();
  const options = inSeries
    ? SHAPE_OPTIONS.filter(({ shape }) => shape !== TIMES_SHAPE.SERIES)
    : SHAPE_OPTIONS;
  const chooseShape = (shape: TimesShape) =>
    change(
      shape === TIMES_SHAPE.SERIES && form.date
        ? { shape, ...changeFirstDay(form, form.date) }
        : { shape },
    );
  return (
    <div className={`grid gap-2 ${inSeries ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
      {options.map(({ shape, name, help }) => (
        <label key={name} className="option-card items-start">
          <input
            type="radio"
            name={`${id}-shape`}
            aria-describedby={`${id}-${shape}`}
            checked={form.shape === shape}
            onChange={() => chooseShape(shape)}
          />
          <span className="min-w-0">
            <span className="block font-semibold">{name}</span>
            <span
              id={`${id}-${shape}`}
              className="mt-1 block text-[0.9375rem] leading-snug text-mute"
            >
              {help}
            </span>
            <ShapePicture shape={shape} />
          </span>
        </label>
      ))}
    </div>
  );
};

/** A time is chosen in one go, so what is wrong with it can be said at once. */
const timeFieldProps = (
  field: 'time' | 'endTime' | 'doorsTime',
  { errors, change, leaveField, hourCycle }: WhenFieldsProps,
) => ({
  hourCycle,
  error: errors[field],
  onChange: (time: string) => {
    change({ [field]: time });
    leaveField(field);
  },
});

const StartFields = (props: WhenFieldsProps) => {
  const { form, errors, change, leaveField, hourCycle } = props;
  if (form.shape === TIMES_SHAPE.SERIES) {
    return (
      <SeriesFields
        form={form}
        errors={errors}
        change={change}
        leaveField={leaveField}
        hourCycle={hourCycle}
      />
    );
  }
  const today = todayIn();
  return (
    <div>
      <div className={PAIR_CLASS}>
        <DatePicker
          label={form.shape === TIMES_SHAPE.SEVERAL_DAYS ? 'First day' : 'Date'}
          value={form.date}
          min={today}
          max={addMonths(today, MONTHS_AHEAD)}
          error={errors.date}
          onChange={(date) => change({ date })}
        />
        <TimePicker label="Start time" value={form.time} {...timeFieldProps('time', props)} />
      </div>
      <p className="mt-1.5 text-[0.9375rem] text-mute">In the venue&apos;s local time.</p>
    </div>
  );
};

const LastDayField = ({ form, errors, change, leaveField }: WhenFieldsProps) => {
  const firstDay = form.date ?? todayIn();
  return (
    <DatePicker
      label="Last day"
      value={form.lastDay}
      min={addDays(firstDay, 1)}
      max={getLatestLastDay(firstDay)}
      hint="It stays on Explore until this day is over."
      error={errors.lastDay}
      onChange={(lastDay) => {
        change({ lastDay });
        leaveField('lastDay');
      }}
    />
  );
};

const EndTimeField = (props: WhenFieldsProps) => {
  const { shape, time, endTime, moreTimes } = props.form;
  const hasMoreStarts = shape === TIMES_SHAPE.SERIES && moreTimes.length > 0;
  const isGuessed = shape !== TIMES_SHAPE.SEVERAL_DAYS && time && endTime === null;
  const hint = [
    hasMoreStarts && 'Of the first start time. The others last as long.',
    isGuessed &&
      `We filled in ${USUAL_EVENT_HOURS} hours. Change it if that is wrong: buyers plan their way home by it.`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <TimePicker
      label="Ends at"
      value={getEndTime(props.form)}
      hint={hint || undefined}
      {...timeFieldProps('endTime', props)}
    />
  );
};

const DoorsTimeField = (props: WhenFieldsProps) => {
  const { form, change } = props;
  return (
    <div>
      <TimePicker
        label="Doors open"
        value={form.doorsTime}
        hint="Optional. When people may come in."
        {...timeFieldProps('doorsTime', props)}
      />
      {form.doorsTime !== null && (
        <TextButton aria-label="Clear when doors open" onClick={() => change({ doorsTime: null })}>
          Clear
        </TextButton>
      )}
    </div>
  );
};

const isTall = (shape: TimesShape, index: number) => {
  switch (shape) {
    case TIMES_SHAPE.ONE_DATE:
      return index === 8;
    case TIMES_SHAPE.SEVERAL_DAYS:
      return index > 5 && index < 11;
    case TIMES_SHAPE.SERIES:
      return index % 4 === 0;
  }
};

const ShapePicture = ({ shape }: { shape: TimesShape }) => (
  <svg aria-hidden viewBox="0 0 102 22" className="mt-3 h-5.5 w-25.5" fill="currentColor">
    {Array.from({ length: 17 }, (_, index) => (
      <rect
        key={index}
        x={index * 6}
        y={isTall(shape, index) ? 0 : 12}
        width="3"
        height={isTall(shape, index) ? 22 : 10}
        opacity={isTall(shape, index) ? 1 : 0.3}
      />
    ))}
  </svg>
);
