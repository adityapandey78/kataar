import { MAX_EVENT_DESCRIPTION } from '@kataar/shared';
import { formatCount } from '@/common/helpers/format';
import { STEP, type Step, STEPS } from '@/modules/shows/constants/wizard-step';
import { venueTimezone } from '@/modules/shows/helpers/event-form';
import { hasNoErrors } from '@/modules/shows/helpers/field-errors';
import { validatePeople } from '@/modules/shows/helpers/people-form';
import { validateRules } from '@/modules/shows/helpers/rules-form';
import { validateTickets } from '@/modules/shows/helpers/ticket-errors';
import { validateTimes } from '@/modules/shows/helpers/time-errors';
import { getEventKind, validateType } from '@/modules/shows/helpers/type-form';
import { getVenueTexts, validateVisit } from '@/modules/shows/helpers/visit-form';
import type { Errors, EventForm } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

export const descriptionError = (description: string): string | null =>
  description.trim().length > MAX_EVENT_DESCRIPTION
    ? `Use at most ${formatCount(MAX_EVENT_DESCRIPTION)} characters.`
    : null;

const validateDetails = (form: EventForm, venue: Venue | null, now: number): Errors => {
  const tooLong = descriptionError(form.about);
  return {
    ...(!form.name.trim() && { name: 'Give the event a name.' }),
    ...validateType(form),
    ...validateTimes(form, venueTimezone(venue), now),
    ...(tooLong && { about: tooLong }),
    ...validateVisit(form.visit, getEventKind(form)),
    ...validatePeople(form.people),
    ...validateRules(form),
  };
};

export const validateStep = (
  step: Step,
  form: EventForm,
  venue: Venue | null,
  now: number,
): Errors => {
  switch (step) {
    case STEP.DETAILS:
      return validateDetails(form, venue, now);
    case STEP.VENUE:
      return venue ? {} : { venue: getVenueTexts(getEventKind(form)).missing };
    case STEP.TICKETS:
      return venue ? validateTickets(form, venue, now) : {};
    case STEP.REVIEW:
      return {};
  }
};

export const findFirstUnfinishedStep = (
  requested: string | null,
  form: EventForm,
  venue: Venue | null,
  now: number,
): Step => {
  const requestedIndex = Math.max(
    STEPS.findIndex((step) => step === requested),
    0,
  );
  const unfinished = STEPS.slice(0, requestedIndex).find(
    (step) => !hasNoErrors(validateStep(step, form, venue, now)),
  );
  return unfinished ?? STEPS[requestedIndex]!;
};
