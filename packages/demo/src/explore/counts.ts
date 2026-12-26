import {
  DAY_MS,
  HOUR_MS,
  NIGHT_ENDS_HOUR,
  type ChoiceCounts,
  type DiscoveryCounts,
  EVENT_CATEGORY,
  FESTIVALS_FOR_MONTHS,
  indiaDay,
  isForChildren,
  isUnderOutdoors,
  type KindCount,
  maxOrganizerPriceFor,
  SECOND_CATEGORY,
  SETTING,
  toDiscoveryCounts,
} from '@kataar/shared';
import type { Choice, DiscoverQuestion, Filters, ShownEvent } from '../types/explore.ts';
import { isInSetting, isOnBetween } from './filters.ts';

/** Each choice without its own filter, or a city that is chosen would be the only one left to choose. */
const matchingWithout = (
  events: ShownEvent[],
  filters: Filters,
  leftOut?: Choice,
): ShownEvent[] => {
  const others = Object.entries(filters).filter(([name]) => name !== leftOut);
  return events.filter((event) => others.every(([, fits]) => fits(event)));
};

const countBy = <Name extends string>(
  events: ShownEvent[],
  namesOf: (event: ShownEvent) => (Name | null)[],
): Map<Name, ShownEvent[]> => {
  const named = new Map<Name, ShownEvent[]>();
  for (const event of events) {
    for (const name of namesOf(event)) {
      if (name !== null) {
        named.set(name, [...(named.get(name) ?? []), event]);
      }
    }
  }
  return named;
};

const toKindCounts = <Name extends string>(named: Map<Name, ShownEvent[]>): KindCount<Name>[] =>
  [...named].map(([kind, events]) => ({
    kind,
    events: events.length,
    outings: events.filter(({ details }) => isUnderOutdoors(details)).length,
  }));

const toRange = (events: ShownEvent[]): ChoiceCounts['prices'] => {
  if (events.length === 0) {
    return { lowestMinor: null, highestMinor: null };
  }
  const prices = events.map(({ card }) => maxOrganizerPriceFor(card.cheapest.priceMinor));
  return { lowestMinor: Math.min(...prices), highestMinor: Math.max(...prices) };
};

const monthOf = (at: number) => indiaDay(at).slice(0, 7);

/** All that it touches. Its last night is over when the next morning comes, so one until 2 am on the 1st is not in that month. */
export const monthsOf = (
  {
    startsAt,
    details: { endsAt },
  }: Pick<ShownEvent, 'startsAt'> & {
    details: Pick<ShownEvent['details'], 'endsAt'>;
  },
  now: Date,
): string[] => {
  const start = startsAt.getTime();
  const last = Math.max(
    start,
    endsAt === null ? 0 : Date.parse(endsAt) - NIGHT_ENDS_HOUR * HOUR_MS,
  );
  const months = new Set<string>();
  for (let day = Math.max(start, now.getTime()); day < last; day += DAY_MS) {
    months.add(monthOf(day));
  }
  return [...months.add(monthOf(Math.max(last, now.getTime())))];
};

const countMonths = (events: ShownEvent[], now: Date): DiscoveryCounts['months'] =>
  events.length < FESTIVALS_FOR_MONTHS
    ? []
    : [...countBy(events, (event) => monthsOf(event, now))]
        .map(([month, ofMonth]) => ({ month, events: ofMonth.length }))
        .toSorted((a, b) => a.month.localeCompare(b.month));

/** `events` match the words, whatever days and filters were asked for. */
export const countChoices = (
  events: ShownEvent[],
  filters: Filters,
  { from, to, category }: DiscoverQuestion,
  now: Date,
): DiscoveryCounts => {
  const inPeriod = events.filter((event) => isOnBetween(event, from, to));
  const without = (leftOut?: Choice) => matchingWithout(inPeriod, filters, leftOut);
  const ofKinds = without('ofKind');
  const inSettings = without('inSetting');
  const counts = toDiscoveryCounts(
    {
      total: without().length,
      byCity: [...countBy(without('inCity'), ({ card }) => [card.venue.city])].map(
        ([city, inCity]) => ({ city, events: inCity.length }),
      ),
      byCategory: toKindCounts(
        countBy(ofKinds, ({ card }) => [
          card.category,
          (card.type && SECOND_CATEGORY[card.type]) ?? null,
        ]),
      ),
      byType: toKindCounts(countBy(ofKinds, ({ card }) => [card.type])),
      byLanguage: [...countBy(without('inLanguage'), ({ details }) => details.languages)].map(
        ([language, inLanguage]) => ({ language, events: inLanguage.length }),
      ),
      visits: {
        indoors: inSettings.filter((event) => isInSetting(event, SETTING.INDOORS)).length,
        outdoors: inSettings.filter((event) => isInSetting(event, SETTING.OUTDOORS)).length,
        forChildren: without('forTheYoung').filter(({ details }) => isForChildren(details)).length,
      },
      prices: toRange(without('forPrice')),
    },
    category ?? undefined,
  );
  return category === EVENT_CATEGORY.FESTIVAL
    ? { ...counts, months: countMonths(matchingWithout(events, filters), now) }
    : counts;
};
