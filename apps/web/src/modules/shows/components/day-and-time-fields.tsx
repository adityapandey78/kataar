import { DatePicker, TimePicker } from '@/common/components/controls';
import { todayIn } from '@/common/helpers/calendar';
import type { DayAndTimeFieldsProps } from '@/modules/shows/types/components';

export const DayAndTimeFields = ({
  className,
  dayLabel,
  timeLabel,
  moment,
  form,
  errors,
  latest,
  hourCycle,
  change,
  leaveField,
}: DayAndTimeFieldsProps) => {
  const dateField = `${moment}Date` as const;
  const timeField = `${moment}Time` as const;
  return (
    <div className={`grid items-start sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] ${className}`}>
      <DatePicker
        label={dayLabel}
        value={form[dateField] ?? null}
        min={todayIn()}
        max={latest ?? undefined}
        error={errors[dateField]}
        onChange={(date) => {
          change({ [dateField]: date });
          // Another day can make a time that was chosen before too early or too late
          if (form[timeField]) {
            leaveField(timeField);
          }
        }}
      />
      <TimePicker
        label={timeLabel}
        value={form[timeField] ?? null}
        hourCycle={hourCycle}
        error={errors[timeField]}
        onChange={(time) => {
          change({ [timeField]: time });
          leaveField(timeField);
        }}
      />
    </div>
  );
};
