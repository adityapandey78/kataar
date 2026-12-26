'use client';
import { useState } from 'react';
import { weekday } from '@/common/helpers/calendar';
import { focusFirstError } from '@/common/helpers/focus';
import { wallClock } from '@/common/helpers/wall-clock';
import { useAction } from '@/common/hooks/use-action';
import { InlineForm } from '@/modules/shows/components/inline-form';
import { SeriesFields } from '@/modules/shows/components/series-fields';
import { filterErrors, hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { copyDateTo } from '@/modules/shows/helpers/form-times';
import {
  getSeriesDates,
  getSlotMoment,
  NO_DATES,
  validateDates,
} from '@/modules/shows/helpers/series-form';
import { datesAdded } from '@/modules/shows/helpers/show-messages';
import { useTouchedFields } from '@/modules/shows/hooks/use-touched-fields';
import type { DatesPanelProps, OpenInlineForm } from '@/modules/shows/types/components';
import type { DatesForm } from '@/modules/shows/types/helpers';

export const AddDatesForm = ({
  show,
  doorsAt,
  now,
  hourCycle,
  onAdd,
  formRef,
  closeForm,
}: DatesPanelProps & OpenInlineForm) => {
  const { timezone } = show.venue;
  const { busy, error, run } = useAction();
  const [form, setForm] = useState<DatesForm>(() => {
    const { date, time } = wallClock(show.startsAt, timezone);
    return { ...NO_DATES, time, weekdays: [weekday(date)] };
  });
  const { isTouched, leaveField, setTouchedFields } = useTouchedFields();
  const errors = validateDates(form, timezone, Date.parse(now), 1);

  const save = async () => {
    if (!hasNoErrors(errors)) {
      setTouchedFields(new Set(Object.keys(errors)));
      setTimeout(() => focusFirstError(formRef.current));
      return;
    }
    const newDates = getSeriesDates(form).map((slot) =>
      copyDateTo({ ...show, doorsAt }, getSlotMoment(slot, timezone)),
    );
    if (await run(() => onAdd(newDates), datesAdded(show.name, newDates.length))) {
      closeForm();
    }
  };
  return (
    <InlineForm
      formRef={formRef}
      className="mt-4 grid gap-6 border-t border-line pt-5"
      busy={busy}
      onSave={() => void save()}
      onCancel={closeForm}
    >
      <SeriesFields
        form={form}
        errors={filterErrors(errors, isTouched)}
        change={(part) => setForm((current) => ({ ...current, ...part(current) }))}
        leaveField={leaveField}
        hourCycle={hourCycle}
      />
      <p className="text-mute">
        New dates are like this one: the same venue, prices, words and poster. They are drafts until
        you put them on sale.
      </p>
      {error && (
        <p role="alert" className="border-l-4 border-alert py-1 pl-4 font-medium text-alert">
          {error}
        </p>
      )}
    </InlineForm>
  );
};
