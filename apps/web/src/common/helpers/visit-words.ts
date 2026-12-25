import {
  daysOf,
  type EventKind,
  isOuting,
  type Level,
  levelOf,
  type Visit,
  VISIT_KIND,
  visitKindOf,
} from '@kataar/shared';
import { LEVEL_WORDS, OPEN_TERM, WEATHER_WORDS } from '@/common/constants/visit';
import { ageInWords } from '@/common/helpers/age';
import { eventDate, formatCount, formatDay, plural } from '@/common/helpers/format';

const HOUR_MS = 3_600_000;

export interface VisitFact {
  term: string;
  /** In a word, before the sentence that says what it means. */
  name?: string;
  words: string;
}

/** A trek is hard or not, and a class is for beginners or not. */
export const levelTerm = (event: EventKind): string =>
  isOuting(event) ? 'How hard' : 'Who it is for';

/** What the organizer has said, as buyers read it. What nobody said, and what makes no sense for this type, is left out. */
export const visitFacts = (event: EventKind & Visit): VisitFact[] => {
  switch (visitKindOf(event)) {
    case VISIT_KIND.WATCH:
      return [];
    case VISIT_KIND.DROP_IN:
      return said([{ term: OPEN_TERM, words: event.openingHours }]);
    case VISIT_KIND.TAKE_PART: {
      const level = levelOf(event);
      return said([
        {
          term: levelTerm(event),
          words: level && LEVEL_WORDS[level].means,
          ...(level && { name: LEVEL_WORDS[level].name }),
        },
        { term: 'Included', words: event.included.join(', ') },
        { term: 'Not included', words: event.notIncluded.join(', ') },
        { term: 'Bring', words: event.bring.join(', ') },
        {
          term: 'If the weather is bad',
          words: isOuting(event) && event.weather ? WEATHER_WORDS[event.weather].means : null,
        },
      ]);
    }
  }
};

const said = (facts: (Omit<VisitFact, 'words'> & { words: string | null })[]): VisitFact[] =>
  facts.flatMap(({ words, ...fact }) => (words ? [{ ...fact, words }] : []));

interface Times {
  startsAt: string;
  endsAt: string | null;
}

/** A pass begins with the first of its dates and ends with the last, so its times say nothing about any of them. */
interface Passable {
  isPass: boolean;
}

/** From the meeting point and back to it. A tent for the night counts in days. Null: it does not say when it ends. */
export const hoursOf = ({ startsAt, endsAt }: Times, timeZone: string): string | null => {
  if (endsAt === null) {
    return null;
  }
  const { first, last } = daysOf({ startsAt, endsAt }, timeZone);
  if (first !== last) {
    return plural(Math.round((Date.parse(last) - Date.parse(first)) / (24 * HOUR_MS)) + 1, 'day');
  }
  const hours = Math.max(
    1,
    Math.round(((Date.parse(endsAt) - Date.parse(startsAt)) / HOUR_MS) * 2) / 2,
  );
  return Number.isInteger(hours) ? plural(hours, 'hour') : `${formatCount(hours)} hours`;
};

/** When an outing leaves and comes back. Nothing for anything else, whose times say enough. */
export const outingTimes = (event: EventKind & Times & Passable, timeZone: string): VisitFact[] => {
  if (!isOuting(event) || event.isPass) {
    return [];
  }
  const { startsAt, endsAt } = event;
  const { first, last } = daysOf(event, timeZone);
  const back =
    endsAt &&
    `About ${eventDate(endsAt, timeZone).time}${first === last ? '' : ` on ${formatDay(endsAt, timeZone)}`}, at the meeting point`;
  return said([
    { term: 'Be there at', words: `${eventDate(startsAt, timeZone).time}. We leave on time.` },
    { term: 'Back by', words: back },
  ]);
};

/** Until when a ticket for an exhibition is good for one visit. Null: it is for one day, or a pass, or nothing that people drop in to. */
export const goodUntil = (event: EventKind & Times & Passable, timeZone: string): string | null => {
  const { first, last } = daysOf(event, timeZone);
  return visitKindOf(event) === VISIT_KIND.DROP_IN && first !== last && !event.isPass
    ? formatDay(`${last}T00:00:00Z`, 'UTC')
    : null;
};

/** The venue of an outing or a class is where people meet. */
export const venueTerm = (event: EventKind): string =>
  visitKindOf(event) === VISIT_KIND.TAKE_PART ? 'Meet at' : 'Venue';

/** What somebody asks first who wants to go along. Empty for anything that says no level, because the card has no room for more. */
export const outingLine = ({
  level,
  minAge,
  venue,
  isPass,
  ...times
}: Times &
  Passable & {
    level: Level | null;
    minAge: number | null;
    venue: { timezone: string };
  }): string[] => {
  if (level === null) {
    return [];
  }
  return [
    LEVEL_WORDS[level].name,
    !isPass && hoursOf(times, venue.timezone),
    minAge !== null && ageInWords(minAge),
  ].filter((words) => typeof words === 'string');
};
