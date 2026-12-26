import {
  DAY_MS,
  HOUR_MS,
  daysOf,
  type EventKind,
  isOuting,
  levelOf,
  type Visit,
  VISIT_KIND,
  visitKindOf,
} from '@kataar/shared';
import { LEVEL_WORDS, OPEN_TERM, WEATHER_WORDS } from '@/common/constants/visit';
import { ageInWords } from '@/common/helpers/age';
import {
  eventDate,
  formatCount,
  formatDay,
  plural,
  formatCalendarDay,
} from '@/common/helpers/format';
import type {
  EventPeriod,
  MaybePass,
  OutingInfo,
  PossibleFact,
  VisitFact,
} from '@/common/types/helpers';

export const visitFacts = (event: EventKind & Visit): VisitFact[] => {
  switch (visitKindOf(event)) {
    case VISIT_KIND.WATCH:
      return [];
    case VISIT_KIND.DROP_IN:
      return withoutEmpty([{ term: OPEN_TERM, text: event.openingHours }]);
    case VISIT_KIND.TAKE_PART:
      return withoutEmpty([
        levelFact(event),
        { term: 'Included', text: event.included.join(', ') },
        { term: 'Not included', text: event.notIncluded.join(', ') },
        { term: 'Bring', text: event.bring.join(', ') },
        {
          term: 'If the weather is bad',
          text: isOuting(event) && event.weather ? WEATHER_WORDS[event.weather].means : null,
        },
      ]);
  }
};

const withoutEmpty = (facts: PossibleFact[]): VisitFact[] =>
  facts.flatMap(({ text, ...fact }) => (text ? [{ ...fact, text }] : []));

const levelFact = (event: EventKind & Visit): PossibleFact => {
  const term = isOuting(event) ? 'How hard' : 'Who it is for';
  const level = levelOf(event);
  if (!level) {
    return { term, text: null };
  }
  const { name, means } = LEVEL_WORDS[level];
  return { term, name, text: means };
};

/** Null: it does not say when it ends. */
export const durationText = (
  { startsAt, endsAt }: EventPeriod,
  timeZone: string,
): string | null => {
  if (endsAt === null) {
    return null;
  }
  const { first, last } = daysOf({ startsAt, endsAt }, timeZone);
  if (first !== last) {
    const dayCount = Math.round((Date.parse(last) - Date.parse(first)) / DAY_MS) + 1;
    return plural(dayCount, 'day');
  }
  const exactHours = (Date.parse(endsAt) - Date.parse(startsAt)) / HOUR_MS;
  const hours = Math.max(1, Math.round(exactHours * 2) / 2);
  return Number.isInteger(hours) ? plural(hours, 'hour') : `${formatCount(hours)} hours`;
};

export const outingTimes = (
  event: EventKind & EventPeriod & MaybePass,
  timeZone: string,
): VisitFact[] => {
  if (!isOuting(event) || event.isPass) {
    return [];
  }
  return withoutEmpty([
    {
      term: 'Be there at',
      text: `${eventDate(event.startsAt, timeZone).time}. We leave on time.`,
    },
    { term: 'Back by', text: returnText(event, timeZone) },
  ]);
};

const returnText = (event: EventPeriod, timeZone: string): string | null => {
  if (!event.endsAt) {
    return null;
  }
  const { first, last } = daysOf(event, timeZone);
  const { time } = eventDate(event.endsAt, timeZone);
  const day = first === last ? '' : ` on ${formatDay(event.endsAt, timeZone)}`;
  return `About ${time}${day}, at the meeting point`;
};

/** Null: it is for one day, or a pass, or nothing that people drop in to. */
export const validUntilText = (
  event: EventKind & EventPeriod & MaybePass,
  timeZone: string,
): string | null => {
  const { first, last } = daysOf(event, timeZone);
  const isForAnyDay = visitKindOf(event) === VISIT_KIND.DROP_IN && first !== last && !event.isPass;
  return isForAnyDay ? formatCalendarDay(last) : null;
};

export const venueTerm = (event: EventKind): string =>
  visitKindOf(event) === VISIT_KIND.TAKE_PART ? 'Meet at' : 'Venue';

/** Empty for anything that says no level, because the card has no room for more. */
export const outingSummary = ({
  level,
  minAge,
  venue,
  isPass,
  ...period
}: OutingInfo): string[] => {
  if (level === null) {
    return [];
  }
  return [
    LEVEL_WORDS[level].name,
    isPass ? null : durationText(period, venue.timezone),
    minAge === null ? null : ageInWords(minAge),
  ].filter((fact) => fact !== null);
};
