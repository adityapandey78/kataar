import type { EventType } from '../constants/event-types.ts';
import { EVENT_CATEGORY, type EventCategory } from '../constants/event.ts';
import { SETTING } from '../constants/visit.ts';
import type { DiscoveryCounts } from '../contracts/discover.ts';
import { toBuyerPrice } from './booking-fee.ts';
import { cityNamed } from './cities.ts';
import { isListOfOutings } from './visit.ts';
import type { ChoiceCounts } from '../types/explore.ts';

export const toDiscoveryCounts = (
  { total, byCity, byCategory, byType, byLanguage, visits, prices }: ChoiceCounts,
  chosenCategory: EventCategory | undefined,
): DiscoveryCounts => {
  // A type is counted as the list shows it that a press on it leads to
  const leadsToOutings = (type: EventType) =>
    isListOfOutings({ type }) || chosenCategory === EVENT_CATEGORY.OUTDOORS;
  const categories = byCategory.map(({ kind, events, outings }) => ({
    category: kind,
    events: isListOfOutings({ category: kind }) ? outings : events,
  }));
  const types = byType.map(({ kind, events, outings }) => ({
    type: kind,
    events: leadsToOutings(kind) ? outings : events,
  }));
  const settings = [
    { setting: SETTING.INDOORS, events: visits.indoors },
    { setting: SETTING.OUTDOORS, events: visits.outdoors },
  ];
  return {
    total,
    cities: fullestFirst(addUpCities(byCity), ({ name }) => name),
    categories: fullestFirst(categories.filter(hasEvents), ({ category }) => category),
    types: fullestFirst(types.filter(hasEvents), ({ type }) => type),
    languages: fullestFirst(byLanguage, ({ language }) => language),
    settings: settings.filter(hasEvents),
    forChildren: visits.forChildren,
    months: [],
    prices: toPriceRange(prices),
  };
};

const addUpCities = (byCity: ChoiceCounts['byCity']): DiscoveryCounts['cities'] => {
  const eventsIn = new Map<string, number>();
  for (const { city, events } of byCity) {
    const name = cityNamed(city)?.name ?? city;
    eventsIn.set(name, (eventsIn.get(name) ?? 0) + events);
  }
  return [...eventsIn].map(([name, events]) => ({ name, events }));
};

const toPriceRange = ({
  lowestMinor,
  highestMinor,
}: ChoiceCounts['prices']): DiscoveryCounts['prices'] => {
  if (lowestMinor === null || highestMinor === null) {
    return null;
  }
  return {
    lowestMinor: toBuyerPrice(lowestMinor).priceMinor,
    highestMinor: toBuyerPrice(highestMinor).priceMinor,
  };
};

const hasEvents = ({ events }: { events: number }) => events > 0;

const fullestFirst = <Choice extends { events: number }>(
  choices: Choice[],
  nameOf: (choice: Choice) => string,
): Choice[] =>
  choices.toSorted((a, b) => b.events - a.events || nameOf(a).localeCompare(nameOf(b)));
