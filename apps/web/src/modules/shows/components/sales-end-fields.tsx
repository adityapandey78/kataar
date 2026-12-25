import { useId } from 'react';
import type { HourCycle } from '@kataar/shared';
import { DatePicker, TimePicker } from '@/common/components/controls';
import { todayIn } from '@/common/helpers/calendar';
import { SALES_END, type SalesEnd, TIMES_SHAPE } from '@/modules/shows/constants/form';
import { salesEndOf } from '@/modules/shows/helpers/form-times';
import type { TimesForm } from '@/modules/shows/types/helpers';
import type { StepProps } from '@/modules/shows/types/shows';

const WAYS: { end: SalesEnd; name: string }[] = [
  { end: SALES_END.AT_START, name: 'When it starts' },
  { end: SALES_END.AT_END, name: 'When it ends' },
  { end: SALES_END.AT_SET_TIME, name: 'At a set time' },
];

/** Until when buyers can buy online. */
export const SalesEndFields = ({
  form,
  errors,
  change,
  leaveField,
  hourCycle,
}: StepProps & { form: TimesForm; hourCycle: HourCycle }) => {
  const id = useId();
  const chosen = salesEndOf(form);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-[1.125rem] font-bold">When do online sales end?</legend>
      <div
        className={`grid gap-2 ${form.shape === TIMES_SHAPE.SERIES ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}
      >
        {/* One moment cannot be the end of sales for twelve dates */}
        {WAYS.filter(
          ({ end }) => end !== SALES_END.AT_SET_TIME || form.shape !== TIMES_SHAPE.SERIES,
        ).map(({ end, name }) => (
          <label key={end} className="option-card">
            <input
              type="radio"
              name={`${id}-end`}
              checked={chosen === end}
              onChange={() => change({ salesEnd: end })}
            />
            <span className="font-semibold">{name}</span>
          </label>
        ))}
      </div>
      {chosen === SALES_END.AT_SET_TIME && (
        <div className="mt-5 grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <DatePicker
            label="Last day of sales"
            value={form.salesEndDate}
            min={todayIn()}
            max={(form.shape === TIMES_SHAPE.SEVERAL_DAYS ? form.lastDay : form.date) ?? undefined}
            error={errors.salesEndDate}
            onChange={(salesEndDate) => {
              change({ salesEndDate });
              // Another day can make a time that was chosen before too early or too late
              if (form.salesEndTime) {
                leaveField('salesEndTime');
              }
            }}
          />
          <TimePicker
            label="Sales end at"
            value={form.salesEndTime}
            hourCycle={hourCycle}
            error={errors.salesEndTime}
            onChange={(salesEndTime) => {
              change({ salesEndTime });
              leaveField('salesEndTime');
            }}
          />
        </div>
      )}
      <p className="mt-2 text-[0.9375rem] text-mute">
        In the venue&apos;s local time. You can go on selling at the door.
      </p>
    </fieldset>
  );
};
