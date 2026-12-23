import { MAX_EVENT_DESCRIPTION, MAX_EVENT_NAME } from '@kataar/shared';
import { type EventCategory, EVENT_CATEGORIES, type HourCycle } from '@kataar/shared';
import { DatePicker } from '@/common/components/date-picker';
import { Field, TextArea } from '@/common/components/field';
import { Select } from '@/common/components/select';
import { TimePicker } from '@/common/components/time-picker';
import { CATEGORIES } from '@/common/constants/categories';
import { addMonths, todayIn } from '@/common/helpers/calendar';
import type { EventForm } from '@/modules/shows/helpers/event-form';
import type { StepProps } from '@/modules/shows/types';

const CATEGORY_OPTIONS = EVENT_CATEGORIES.map((value) => ({ value, label: CATEGORIES[value].one }));
const MONTHS_AHEAD = 24;

export function DetailsStep({ form, errors, change, leaveField, hourCycle }: StepProps & { form: EventForm; hourCycle: HourCycle }) {
  const today = todayIn();
  return (
    <>
      <Field label="Event name" value={form.name} maxLength={MAX_EVENT_NAME} autoComplete="off" error={errors.name} onChange={(event) => change({ name: event.target.value })} onBlur={() => leaveField('name')} />
      <Select label="Category" value={form.category} options={CATEGORY_OPTIONS} searchable={false} placeholder="Choose one" error={errors.category} onChange={(value) => change({ category: value as EventCategory })} />
      <div>
        <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <DatePicker label="Date" value={form.date} min={today} max={addMonths(today, MONTHS_AHEAD)} error={errors.date} onChange={(date) => change({ date })} />
          <TimePicker
            label="Start time"
            value={form.time}
            hourCycle={hourCycle}
            error={errors.time}
            onChange={(time) => {
              change({ time });
              leaveField('time');
            }}
          />
        </div>
        <p className="mt-1.5 text-[0.9375rem] text-mute">In the venue&apos;s local time.</p>
      </div>
      <TextArea
        label="About, optional"
        rows={5}
        value={form.about}
        error={errors.about}
        hint={
          <span className="flex justify-between gap-4">
            <span>Plain text. What happens, who it is for, how long it lasts.</span>
            <span className="figures shrink-0">
              {form.about.length} / {MAX_EVENT_DESCRIPTION}
            </span>
          </span>
        }
        onChange={(event) => change({ about: event.target.value })}
        onBlur={() => leaveField('about')}
      />
    </>
  );
}
