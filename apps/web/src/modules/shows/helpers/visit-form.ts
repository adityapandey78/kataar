import {
  type EventKind,
  isOuting,
  levelOf,
  levelsOf,
  MAX_THING,
  MAX_THINGS,
  type Visit,
  VISIT_KIND,
  visitKindOf,
} from '@kataar/shared';
import type { Errors, VisitForm } from '@/modules/shows/types/helpers';

export const EMPTY_VISIT: VisitForm = {
  level: null,
  included: '',
  notIncluded: '',
  bring: '',
  weather: null,
  openingHours: '',
  setting: null,
  forChildren: null,
};

export const NO_VISIT_ANSWERS: Visit = {
  level: null,
  included: [],
  notIncluded: [],
  bring: [],
  weather: null,
  openingHours: null,
  setting: null,
  forChildren: null,
};

/** What is typed as a list, with commas between. */
export const VISIT_LIST_FIELDS = ['included', 'notIncluded', 'bring'] as const;

/** What an event is asked besides where it is held and whether it is for children. An answer to anything else is kept while its type is chosen, and not sent. */
export const getVisitQuestions = (event: EventKind) => {
  const kind = visitKindOf(event);
  return {
    levels: levelsOf(event),
    things: kind === VISIT_KIND.TAKE_PART,
    weather: isOuting(event),
    openingHours: kind === VISIT_KIND.DROP_IN,
  };
};

export const getVenueTexts = (event: EventKind) =>
  visitKindOf(event) === VISIT_KIND.TAKE_PART
    ? {
        heading: 'Where do you meet?',
        hint: 'Say it so that a stranger finds it at 5 in the morning.',
        missing: 'Say where people should meet.',
      }
    : { heading: 'Where is it?', hint: null, missing: 'Choose a venue, or add one.' };

// ponytail: "1,000 rupees in cash" becomes two things. Give each a field of its own when organizers complain
const parseList = (typed: string): string[] => [
  ...new Set(
    typed
      .split(/[,\n]/)
      .map((thing) => thing.trim())
      .filter(Boolean),
  ),
];

export const validateVisit = (form: VisitForm, event: EventKind): Errors => {
  const questions = getVisitQuestions(event);
  const errors: Errors = {};
  if (questions.openingHours && !form.openingHours.trim()) {
    errors.openingHours = 'Tell people when it is open.';
  }
  if (!questions.things) {
    return errors;
  }
  for (const field of VISIT_LIST_FIELDS) {
    const things = parseList(form[field]);
    if (things.length > MAX_THINGS) {
      errors[field] = `Use at most ${MAX_THINGS} of them.`;
    }
    if (things.some((thing) => thing.length > MAX_THING)) {
      errors[field] = `Use at most ${MAX_THING} characters for each. Commas separate them.`;
    }
  }
  return errors;
};

/** Only for a form without errors. What its type is not asked is left out, and the API keeps it: a trek that was a class for a minute has lost nothing. */
export const toVisitBody = (form: VisitForm, event: EventKind): Partial<Visit> => {
  const questions = getVisitQuestions(event);
  // A level that was chosen for another type is not this one's to take back
  const isLevelOfType = form.level === null || levelOf({ ...event, level: form.level }) !== null;
  return {
    ...(questions.levels.length > 0 && isLevelOfType && { level: form.level }),
    ...(questions.things && {
      included: parseList(form.included),
      notIncluded: parseList(form.notIncluded),
      bring: parseList(form.bring),
    }),
    ...(questions.weather && { weather: form.weather }),
    ...(questions.openingHours && { openingHours: form.openingHours.trim() || null }),
    setting: form.setting,
    forChildren: form.forChildren,
  };
};

export const toVisitForm = ({
  level,
  included,
  notIncluded,
  bring,
  weather,
  openingHours,
  setting,
  forChildren,
}: Visit): VisitForm => ({
  level,
  included: included.join(', '),
  notIncluded: notIncluded.join(', '),
  bring: bring.join(', '),
  weather,
  openingHours: openingHours ?? '',
  setting,
  forChildren,
});
