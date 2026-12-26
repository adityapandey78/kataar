import { momentAt } from '@/common/helpers/wall-clock';
import { TIME_PASSED } from '@/modules/shows/helpers/series-form';
import type { Errors, OpeningTimeForm } from '@/modules/shows/types/helpers';

/** Of all sales, or of one batch. Null without a set time, and while the time is not chosen. */
export const getOpeningMoment = (
  { opensLater, opensDate, opensTime }: OpeningTimeForm,
  timezone: string,
): number | null =>
  opensLater && opensDate && opensTime ? momentAt(opensDate, opensTime, timezone) : null;

export const validateOpening = (
  form: OpeningTimeForm,
  start: number | null,
  timezone: string,
  now: number,
): Errors => {
  if (!form.opensLater) {
    return {};
  }
  const errors: Errors = {};
  if (!form.opensDate) {
    errors.opensDate = 'Choose the day sales open.';
  }
  if (!form.opensTime) {
    errors.opensTime = 'Choose the time sales open.';
  }
  const opening = getOpeningMoment(form, timezone);
  if (opening === null) {
    return errors;
  }
  if (opening <= now) {
    errors.opensTime = TIME_PASSED;
  } else if (start !== null && opening >= start) {
    errors.opensTime = 'Sales must open before the event starts.';
  }
  return errors;
};
