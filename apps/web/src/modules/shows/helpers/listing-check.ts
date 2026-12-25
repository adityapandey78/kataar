import {
  levelOf,
  LISTING_POINT,
  listingCheck,
  type ListingFacts,
  type ListingPoint,
  MAX_AGE,
  TELLING_DESCRIPTION,
  TYPE_NAMES,
} from '@kataar/shared';
import { LEVEL_WORDS, WEATHER_WORDS } from '@/common/constants/visit';
import { ageInWords } from '@/common/helpers/age';
import { categoryOf } from '@/common/helpers/event-label';
import { eventDate, formatCount, formatDayTime, plural } from '@/common/helpers/format';
import { languagesInWords } from '@/common/helpers/languages';
import type { Sales } from '@/common/services/sales';
import { LISTING_CHECK, TIMES_SHAPE } from '@/modules/shows/constants/form';
import { type EventForm, eventKindOf } from '@/modules/shows/helpers/event-form';
import { endOf, timeErrors, type TimesForm, timesFrom } from '@/modules/shows/helpers/form-times';
import { SOMETHING_ELSE } from '@/modules/shows/helpers/type-choice';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Venue } from '@/modules/shows/services/shows-api';

/** An event as the listing check sees it, from the form it is typed in or from its page. */
export interface Listing {
  facts: ListingFacts;
  /** By the clock at the venue. An end that is only a guess is missing in it. */
  times: TimesForm;
  timezone: string;
  /** Said or guessed. Null: it has none. */
  endsAt: string | null;
  minAge: number | null;
}

/** Only for a form whose details are finished. */
export const listingOfForm = (form: EventForm, { address, timezone }: Venue): Listing => {
  const minAge = wholeNumber(form.minAge, MAX_AGE);
  const end = endOf(form, timezone);
  return {
    facts: {
      ...eventKindOf(form),
      suggestedType: form.type === SOMETHING_ELSE ? form.ownType.trim() : null,
      hasPoster: form.poster !== null,
      aboutLength: form.about.trim().length,
      address,
      endIsSaid: form.endTime !== null,
      ageIsSaid: minAge !== null || form.allAges,
      languages: form.languages,
      level: form.visit.level,
      weather: form.visit.weather,
    },
    times: form,
    timezone,
    endsAt: end === null ? null : new Date(end).toISOString(),
    minAge,
  };
};

export const listingOfSales = ({
  show,
  doorsAt,
  endIsGuess,
  description,
  category,
  type,
  suggestedType,
  minAge,
  allAges,
  languages,
  level,
  weather,
  place,
}: Sales): Listing => {
  const { timezone } = show.venue;
  return {
    facts: {
      type,
      category,
      suggestedType,
      hasPoster: show.poster !== null,
      aboutLength: description?.length ?? 0,
      address: place.address,
      endIsSaid: show.endsAt !== null && !endIsGuess,
      ageIsSaid: minAge !== null || allAges,
      languages,
      level,
      weather,
    },
    times: timesFrom({ ...show, doorsAt, endIsGuess }, timezone),
    timezone,
    endsAt: show.endsAt,
    minAge,
  };
};

/** Both in the order of the points. */
export const checkOf = ({ facts }: Listing): { done: ListingPoint[]; missing: ListingPoint[] } => {
  const { done = [], missing = [] } = Object.groupBy(listingCheck(facts), ({ isDone }) =>
    isDone ? LISTING_CHECK.DONE : LISTING_CHECK.MISSING,
  );
  return {
    [LISTING_CHECK.DONE]: done.map(({ point }) => point),
    [LISTING_CHECK.MISSING]: missing.map(({ point }) => point),
  };
};

const NAMES: Readonly<Record<ListingPoint, string>> = {
  [LISTING_POINT.TYPE]: 'What it is',
  [LISTING_POINT.POSTER]: 'Poster',
  [LISTING_POINT.ABOUT]: 'About',
  [LISTING_POINT.ADDRESS]: 'Address',
  [LISTING_POINT.END]: 'End',
  [LISTING_POINT.AGE]: 'Youngest age',
  [LISTING_POINT.LANGUAGE]: 'Language',
  [LISTING_POINT.LEVEL]: 'How hard',
  [LISTING_POINT.WEATHER]: 'Bad weather',
};
export const pointName = (point: ListingPoint): string => NAMES[point];

/** What is won by it. */
export const missingWords = (point: ListingPoint, listing: Listing): string => {
  switch (point) {
    case LISTING_POINT.TYPE:
      return 'Say what it is, and people find it under the right category.';
    case LISTING_POINT.POSTER:
      return 'Add a poster, and this event can stand on shelves such as "This weekend".';
    case LISTING_POINT.ABOUT:
      return `Write at least ${TELLING_DESCRIPTION} characters about it, and it can stand on shelves. Now: ${listing.facts.aboutLength}.`;
    case LISTING_POINT.ADDRESS:
      return 'Add the address, and it can stand on shelves and on Google.';
    case LISTING_POINT.END:
      return listing.endsAt === null
        ? 'Say when it ends. Buyers plan their way home by it.'
        : `We guessed that it ends at ${endWords(listing)}. Is that right?`;
    case LISTING_POINT.AGE:
      return 'Say from which age, and nobody is turned away at the gate.';
    case LISTING_POINT.LANGUAGE:
      return 'Say in which language it is, and nobody buys the wrong evening.';
    case LISTING_POINT.LEVEL:
      return "Choose how hard it is. People's safety depends on it, and without it this event is not on the page Outdoor activities.";
    case LISTING_POINT.WEATHER:
      return 'Say what happens in bad weather. People ask it first, and without it this event is not on the page Outdoor activities.';
  }
};

export const doneWords = (point: ListingPoint, listing: Listing): string => {
  const { type, category, suggestedType, aboutLength, address, languages, weather } = listing.facts;
  switch (point) {
    case LISTING_POINT.TYPE:
      return suggestedType ?? (type ? TYPE_NAMES[type] : categoryOf(category)).many;
    case LISTING_POINT.POSTER:
      return 'Your poster';
    case LISTING_POINT.ABOUT:
      return plural(aboutLength, 'character');
    case LISTING_POINT.ADDRESS:
      return address ?? '';
    case LISTING_POINT.END:
      return `Ends ${endWords(listing)}`;
    case LISTING_POINT.AGE:
      return ageInWords(listing.minAge);
    case LISTING_POINT.LANGUAGE:
      return languagesInWords(languages);
    case LISTING_POINT.LEVEL: {
      const level = levelOf(listing.facts);
      return level ? LEVEL_WORDS[level].name : '';
    }
    case LISTING_POINT.WEATHER:
      return weather ? WEATHER_WORDS[weather].name : '';
  }
};

const endWords = ({ endsAt, times: { shape }, timezone }: Listing): string =>
  shape === TIMES_SHAPE.SEVERAL_DAYS
    ? formatDayTime(endsAt!, timezone)
    : eventDate(endsAt!, timezone).time;

/** `time` as 'HH:MM' by the clock at the venue. */
export const endAt = (times: TimesForm, time: string, timezone: string): string =>
  new Date(endOf({ ...times, endTime: time }, timezone)!).toISOString();

/** What is wrong with an end. */
export const endProblem = (times: TimesForm, time: string, timezone: string): string | null =>
  timeErrors({ ...times, endTime: time }, timezone, 0).endTime ?? null;

export const totalWords = (done: number, total: number): string =>
  done === total
    ? `All ${formatCount(total)} done`
    : `${formatCount(done)} of ${formatCount(total)} done`;
