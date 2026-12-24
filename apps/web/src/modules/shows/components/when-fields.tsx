import { useId } from 'react';
import type { HourCycle } from '@kataar/shared';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { TextButton } from '@/common/components/text-button';
import { addDays, addMonths, todayIn } from '@/common/helpers/calendar';
import { endTimeOf, lastDayPossible, type TimesForm, USUAL_HOURS } from '@/modules/shows/helpers/form-times';
import type { StepProps } from '@/modules/shows/types';

const MONTHS_AHEAD = 24;

const SHAPES = [
  { several: false, name: 'One date', help: 'It happens once: a concert, a play, a match.' },
  { several: true, name: 'Several days, one ticket', help: 'A festival weekend, an exhibition that runs for weeks, a course on four Sundays.' },
];

const PAIR = 'grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]';

/** When it starts and ends, and when people may come in. */
export function WhenFields({ form, errors, change, leaveField, hourCycle }: StepProps & { form: TimesForm; hourCycle: HourCycle }) {
  const id = useId();
  const today = todayIn();
  const { severalDays } = form;
  /** A time is chosen in one go, so what is wrong with it can be said at once. */
  const timeOf = (field: 'time' | 'endTime' | 'doorsTime') => ({
    hourCycle,
    error: errors[field],
    onChange: (time: string) => {
      change({ [field]: time });
      leaveField(field);
    },
  });
  const ends = <TimePicker label="Ends at" value={endTimeOf(form)} hint={!severalDays && form.time && form.endTime === null ? `We filled in ${USUAL_HOURS} hours. Change it if that is wrong: buyers plan their way home by it.` : undefined} {...timeOf('endTime')} />;
  const doors = (
    <div>
      <TimePicker label="Doors open" value={form.doorsTime} hint="Optional. When people may come in." {...timeOf('doorsTime')} />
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
      <div className="grid gap-2 sm:grid-cols-2">
        {SHAPES.map(({ several, name, help }) => (
          <label key={name} className="option-card items-start">
            <input type="radio" name={`${id}-shape`} aria-describedby={`${id}-${several}`} checked={severalDays === several} onChange={() => change({ severalDays: several })} />
            <span className="min-w-0">
              <span className="block font-semibold">{name}</span>
              <span id={`${id}-${several}`} className="mt-1 block text-[0.9375rem] leading-snug text-mute">
                {help}
              </span>
              <Week several={several} />
            </span>
          </label>
        ))}
      </div>
      <div className="mt-6 grid gap-6">
        <div>
          <div className={PAIR}>
            <DatePicker label={severalDays ? 'First day' : 'Date'} value={form.date} min={today} max={addMonths(today, MONTHS_AHEAD)} error={errors.date} onChange={(date) => change({ date })} />
            <TimePicker label="Start time" value={form.time} {...timeOf('time')} />
          </div>
          <p className="mt-1.5 text-[0.9375rem] text-mute">In the venue&apos;s local time.</p>
        </div>
        {severalDays ? (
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
}

/** A week with the days of the event in it. */
const Week = ({ several }: { several: boolean }) => (
  <svg aria-hidden viewBox="0 0 124 14" className="mt-3 h-3.5 w-31">
    {Array.from({ length: 7 }, (_, day) => (
      <rect key={day} x={day * 18} width="14" height="14" rx="3" fill="currentColor" opacity={(several ? day > 3 : day === 5) ? 1 : 0.2} />
    ))}
    {several && <rect x="72" y="4" width="50" height="6" fill="currentColor" />}
  </svg>
);
