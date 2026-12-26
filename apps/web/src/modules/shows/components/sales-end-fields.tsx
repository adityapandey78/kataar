import type { HourCycle } from '@kataar/shared';
import { OptionCards } from '@/common/components/check-chips';
import { DayAndTimeFields } from '@/modules/shows/components/day-and-time-fields';
import { FORM_MOMENT, SALES_END, type SalesEnd, TIMES_SHAPE } from '@/modules/shows/constants/form';
import { getSalesEndChoice } from '@/modules/shows/helpers/form-times';
import type { TimesForm } from '@/modules/shows/types/helpers';
import type { StepProps } from '@/modules/shows/types/shows';

const SALES_END_OPTIONS: { value: SalesEnd; name: string }[] = [
  { value: SALES_END.AT_START, name: 'When it starts' },
  { value: SALES_END.AT_END, name: 'When it ends' },
  { value: SALES_END.AT_SET_TIME, name: 'At a set time' },
];

export const SalesEndFields = ({
  form,
  errors,
  change,
  leaveField,
  hourCycle,
}: StepProps & { form: TimesForm; hourCycle: HourCycle }) => {
  const chosenEnd = getSalesEndChoice(form);
  const isSeries = form.shape === TIMES_SHAPE.SERIES;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-[1.125rem] font-bold">When do online sales end?</legend>
      <OptionCards
        className={isSeries ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}
        // One moment cannot be the end of sales for twelve dates
        options={SALES_END_OPTIONS.filter(
          ({ value }) => value !== SALES_END.AT_SET_TIME || !isSeries,
        )}
        value={chosenEnd}
        onChange={(salesEnd) => change({ salesEnd })}
      />
      {chosenEnd === SALES_END.AT_SET_TIME && (
        <DayAndTimeFields
          className="mt-5 gap-5"
          dayLabel="Last day of sales"
          timeLabel="Sales end at"
          moment={FORM_MOMENT.SALES_END}
          form={form}
          errors={errors}
          latest={form.shape === TIMES_SHAPE.SEVERAL_DAYS ? form.lastDay : form.date}
          hourCycle={hourCycle}
          change={change}
          leaveField={leaveField}
        />
      )}
      <p className="mt-2 text-[0.9375rem] text-mute">
        In the venue&apos;s local time. You can go on selling at the door.
      </p>
    </fieldset>
  );
};
