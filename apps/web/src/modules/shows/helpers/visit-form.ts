import {
  type EventKind,
  isOuting,
  type Level,
  levelOf,
  levelsOf,
  MAX_THING,
  MAX_THINGS,
  type Setting,
  type Visit,
  VISIT_KIND,
  visitKindOf,
  type WeatherPlan,
} from '@kataar/shared';
import type { Errors } from '@/modules/shows/helpers/event-form';

/** What somebody has to know who takes part or drops in, as it is typed. */
export interface VisitForm {
  level: Level | null;
  /** Separated with commas. */
  included: string;
  notIncluded: string;
  bring: string;
  weather: WeatherPlan | null;
  openingHours: string;
  /** Null: as usual for its type. */
  setting: Setting | null;
  forChildren: boolean | null;
}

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

export const NOTHING_SAID: Visit = {
  level: null,
  included: [],
  notIncluded: [],
  bring: [],
  weather: null,
  openingHours: null,
  setting: null,
  forChildren: null,
};

/** The lists that are typed. */
export const THINGS = ['included', 'notIncluded', 'bring'] as const;

/** What an event is asked besides where it is held and whether it is for children. An answer to anything else is kept while its type is chosen, and not sent. */
export const questionsFor = (event: EventKind) => {
  const kind = visitKindOf(event);
  return {
    levels: levelsOf(event),
    things: kind === VISIT_KIND.TAKE_PART,
    weather: isOuting(event),
    openingHours: kind === VISIT_KIND.DROP_IN,
  };
};

/** Whoever takes part does not go to a venue, but meets the others somewhere. */
export const venueWords = (event: EventKind) =>
  visitKindOf(event) === VISIT_KIND.TAKE_PART
    ? {
        heading: 'Where do you meet?',
        hint: 'Say it so that a stranger finds it at 5 in the morning.',
        missing: 'Say where people should meet.',
      }
    : { heading: 'Where is it?', hint: null, missing: 'Choose a venue, or add one.' };

// ponytail: "1,000 rupees in cash" becomes two things. Give each a field of its own when organizers complain
const thingsIn = (typed: string): string[] => [
  ...new Set(
    typed
      .split(/[,\n]/)
      .map((thing) => thing.trim())
      .filter(Boolean),
  ),
];

export const visitErrors = (form: VisitForm, event: EventKind): Errors => {
  const asked = questionsFor(event);
  const errors: Errors = {};
  if (asked.openingHours && !form.openingHours.trim()) {
    errors.openingHours = 'Tell people when it is open.';
  }
  if (!asked.things) {
    return errors;
  }
  for (const field of THINGS) {
    const things = thingsIn(form[field]);
    if (things.length > MAX_THINGS) {
      errors[field] = `Use at most ${MAX_THINGS} of them.`;
    }
    if (things.some((thing) => thing.length > MAX_THING)) {
      errors[field] = `Use at most ${MAX_THING} characters for each. Commas separate them.`;
    }
  }
  return errors;
};

/** What the API is sent. Only for a form without errors. What its type is not asked is left out, and the API keeps it: a trek that was a class for a minute has lost nothing. */
export const visitBody = (form: VisitForm, event: EventKind): Partial<Visit> => {
  const asked = questionsFor(event);
  // One that was chosen for another type is not this one's to take back
  const isLevelOfThis = form.level === null || levelOf({ ...event, level: form.level }) !== null;
  return {
    ...(asked.levels.length > 0 && isLevelOfThis && { level: form.level }),
    ...(asked.things && {
      included: thingsIn(form.included),
      notIncluded: thingsIn(form.notIncluded),
      bring: thingsIn(form.bring),
    }),
    ...(asked.weather && { weather: form.weather }),
    ...(asked.openingHours && { openingHours: form.openingHours.trim() || null }),
    setting: form.setting,
    forChildren: form.forChildren,
  };
};

/** The other way round. */
export const visitFormOf = ({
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
