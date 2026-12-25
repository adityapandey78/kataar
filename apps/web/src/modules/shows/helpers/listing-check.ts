import { categoryOfType, listingCheck, type ListingFacts, type ListingPoint, MAX_AGE, TELLING_DESCRIPTION, TYPE_NAMES } from '@kataar/shared';
import { ageInWords } from '@/common/helpers/age';
import { categoryOf } from '@/common/helpers/event-label';
import { eventDate, formatCount, formatDayTime, plural } from '@/common/helpers/format';
import { languagesInWords } from '@/common/helpers/languages';
import type { Sales } from '@/common/services/sales';
import { type EventForm, kindOf } from '@/modules/shows/helpers/event-form';
import { endOf, timeErrors, type TimesForm, timesFrom } from '@/modules/shows/helpers/form-times';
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
export function listingOfForm(form: EventForm, { address, timezone }: Venue): Listing {
  const { type = null, suggestedType = null } = { type: undefined, suggestedType: undefined, ...kindOf(form) };
  const minAge = wholeNumber(form.minAge, MAX_AGE);
  const end = endOf(form, timezone);
  return {
    facts: {
      type,
      category: type ? categoryOfType(type) : 'other',
      suggestedType,
      hasPoster: form.poster !== null,
      aboutLength: form.about.trim().length,
      address,
      endIsSaid: form.endTime !== null,
      ageIsSaid: minAge !== null || form.allAges,
      languages: form.languages,
    },
    times: form,
    timezone,
    endsAt: end === null ? null : new Date(end).toISOString(),
    minAge,
  };
}

export function listingOfSales({ show, doorsAt, endIsGuess, description, category, type, suggestedType, minAge, allAges, languages, place }: Sales): Listing {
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
    },
    times: timesFrom({ ...show, doorsAt, endIsGuess }, timezone),
    timezone,
    endsAt: show.endsAt,
    minAge,
  };
}

/** Both in the order of the points. */
export function checkOf({ facts }: Listing): { done: ListingPoint[]; missing: ListingPoint[] } {
  const { done = [], missing = [] } = Object.groupBy(listingCheck(facts), ({ isDone }) => (isDone ? 'done' : 'missing'));
  return { done: done.map(({ point }) => point), missing: missing.map(({ point }) => point) };
}

const NAMES: Readonly<Record<ListingPoint, string>> = { type: 'What it is', poster: 'Poster', about: 'About', address: 'Address', end: 'End', age: 'Youngest age', language: 'Language' };
export const pointName = (point: ListingPoint): string => NAMES[point];

/** What is won by it. */
export function missingWords(point: ListingPoint, listing: Listing): string {
  switch (point) {
    case 'type':
      return 'Say what it is, and people find it under the right category.';
    case 'poster':
      return 'Add a poster, and this event can stand on shelves such as "This weekend".';
    case 'about':
      return `Write at least ${TELLING_DESCRIPTION} characters about it, and it can stand on shelves. Now: ${listing.facts.aboutLength}.`;
    case 'address':
      return 'Add the address, and it can stand on shelves and on Google.';
    case 'end':
      return listing.endsAt === null ? 'Say when it ends. Buyers plan their way home by it.' : `We guessed that it ends at ${endWords(listing)}. Is that right?`;
    case 'age':
      return 'Say from which age, and nobody is turned away at the gate.';
    case 'language':
      return 'Say in which language it is, and nobody buys the wrong evening.';
  }
}

export function doneWords(point: ListingPoint, listing: Listing): string {
  const { type, category, suggestedType, aboutLength, address, languages } = listing.facts;
  switch (point) {
    case 'type':
      return suggestedType ?? (type ? TYPE_NAMES[type] : categoryOf(category)).many;
    case 'poster':
      return 'Your poster';
    case 'about':
      return plural(aboutLength, 'character');
    case 'address':
      return address ?? '';
    case 'end':
      return `Ends ${endWords(listing)}`;
    case 'age':
      return ageInWords(listing.minAge);
    case 'language':
      return languagesInWords(languages);
  }
}

const endWords = ({ endsAt, times: { severalDays }, timezone }: Listing): string => (severalDays ? formatDayTime(endsAt!, timezone) : eventDate(endsAt!, timezone).time);

/** `time` as 'HH:MM' by the clock at the venue. */
export const endAt = (times: TimesForm, time: string, timezone: string): string => new Date(endOf({ ...times, endTime: time }, timezone)!).toISOString();

/** What is wrong with an end. */
export const endProblem = (times: TimesForm, time: string, timezone: string): string | null => timeErrors({ ...times, endTime: time }, timezone, 0).endTime ?? null;

export const totalWords = (done: number, total: number): string => (done === total ? `All ${formatCount(total)} done` : `${formatCount(done)} of ${formatCount(total)} done`);
